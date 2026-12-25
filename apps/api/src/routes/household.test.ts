import type { Household, ReceivedHouseholdInvite } from "@risu/shared/household";
import type { LiveEvent } from "@risu/shared/live";
import type { ShoppingList } from "@risu/shared/shopping";
import type { TestUser } from "../test/authHelpers";
import { householdTopic, userTopic } from "@risu/shared/live";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";
import { createApp } from "../app";
import { householdInvites, householdMembers, households, notifications, shoppingLists, user as userTable } from "../db/schema";
import { deleteAccount } from "../lib/auth/account/accounts";
import { activeListFor } from "../lib/shopping/activeList";
import { call, createRecipe } from "../test/apiHelpers";
import { createTestUser, jsonOf, request } from "../test/authHelpers";
import { createTestContext } from "../test/createTestContext";

let test: ReturnType<typeof createTestContext>;
let app: ReturnType<typeof createApp>;

beforeEach(() => {
  test = createTestContext();
  app = createApp(test.ctx);
});

afterEach(() => {
  test.cleanup();
});

/** Starts over on an instance with email set up (invites by email need it) */
function withMail() {
  test.cleanup();
  test = createTestContext({ RISU_EMAIL_SMTP_HOST: "smtp.example.com", RISU_EMAIL_FROM: "Recipes <recipes@example.com>" });
  app = createApp(test.ctx);
}

const callHousehold = (user: TestUser | undefined, path: string, method?: string, body?: unknown) => call(app, user, `/household${path}`, { method, body });
const mine = async (user: TestUser) => ((await jsonOf(await callHousehold(user, ""))) as { household: Household | null }).household;

/** The first user of a fresh instance is the admin; regular users come after */
async function users(count: number): Promise<TestUser[]> {
  const created: TestUser[] = [await createTestUser(test.ctx)];
  for (let i = 1; i < count; i++) {
    created.push(await createTestUser(test.ctx));
  }
  return created;
}

async function createHousehold(manager: TestUser, body: unknown = { name: "Home" }) {
  const response = await callHousehold(manager, "", "POST", body);
  expect(response.status).toBe(201);
  return ((await jsonOf(response)) as { household: Household }).household;
}

async function invite(manager: TestUser, body: unknown = {}) {
  const response = await callHousehold(manager, "/invites", "POST", body);
  expect(response.status).toBe(201);
  return (await jsonOf(response)).invite as { id: string; token: string; link: string; status: string };
}

async function join(manager: TestUser, member: TestUser) {
  const sent = await invite(manager, { userId: member.id });
  const response = await callHousehold(member, `/invites/${sent.id}/accept`, "POST", { confirm: true });
  expect(response.status).toBe(200);
  return sent;
}

function listen(topics: string[]) {
  const events: LiveEvent[] = [];
  const unsubscribe = test.ctx.live.hub.subscribe(topics, { onEvent: (event) => {
    // Notifications have their own tests; these are about the household resources
    if (!("resource" in event.payload && event.payload.resource === "notifications")) {
      events.push(event);
    }
  }, onClose: () => {} });
  return { events, unsubscribe };
}

describe("household basics", () => {
  it("needs an account", async () => {
    expect((await callHousehold(undefined, "")).status).toBe(401);
    expect((await callHousehold(undefined, "", "POST", { name: "Home" })).status).toBe(401);
  });

  it("is null for someone without one", async () => {
    const [, alice] = await users(2);
    expect(await mine(alice)).toBeNull();
  });

  it("is created by a user who becomes its manager", async () => {
    const [, alice] = await users(2);
    const household = await createHousehold(alice);
    expect(household).toMatchObject({ name: "Home", role: "manager" });
    expect(household.members).toEqual([expect.objectContaining({ userId: alice.id, role: "manager", avatarUrl: null })]);
    expect(await mine(alice)).toEqual(household);
  });

  it("needs a name and has no time zone of its own", async () => {
    const [, bob] = await users(2);
    expect((await callHousehold(bob, "", "POST", { name: "Home", timezone: "Europe/Berlin" })).status).toBe(400);
    expect((await callHousehold(bob, "", "POST", { name: " " })).status).toBe(400);
  });

  it("refuses a second household", async () => {
    const [, alice] = await users(2);
    await createHousehold(alice);
    const response = await callHousehold(alice, "", "POST", { name: "Another" });
    expect(response.status).toBe(409);
    expect((await jsonOf(response)).error).toBe("already_in_household");
  });

  it("is renamed by the manager only", async () => {
    const [, alice, bob, carol] = await users(4);
    await createHousehold(alice);
    await join(alice, bob);
    const renamed = await callHousehold(alice, "", "PATCH", { name: "Our flat" });
    expect(renamed.status).toBe(200);
    expect((await jsonOf(renamed)).household).toMatchObject({ name: "Our flat" });
    expect((await callHousehold(bob, "", "PATCH", { name: "Mine" })).status).toBe(403);
    expect((await callHousehold(carol, "", "PATCH", { name: "Mine" })).status).toBe(404);
    expect((await callHousehold(alice, "", "PATCH", { timezone: "UTC" })).status).toBe(400);
    expect((await callHousehold(alice, "", "PATCH", {})).status).toBe(400);
    expect((await mine(bob))?.name).toBe("Our flat");
  });
});

describe("the time zone of the household's plan", () => {
  const setZone = (user: TestUser, timezone: string | null) => request(app, "/api/v1/me/preferences", { method: "PATCH", body: { timezone }, cookie: user.cookie });
  const planOf = async (user: TestUser) => (await jsonOf(await request(app, "/api/v1/meal-plan?from=2026-12-16&to=2026-12-16", { cookie: user.cookie }))).plan;

  it("is the manager's, follows their changes and tells the members", async () => {
    const [, alice, bob] = await users(3);
    const { id } = await createHousehold(alice);
    await join(alice, bob);
    expect((await planOf(bob)).timezone).toBe("UTC");
    const { events, unsubscribe } = listen([householdTopic(id)]);
    expect((await setZone(alice, "Pacific/Kiritimati")).status).toBe(200);
    expect(events.map((event) => event.payload)).toEqual([{ resource: "household" }]);
    const plan = await planOf(bob);
    expect(plan.timezone).toBe("Pacific/Kiritimati");
    expect(plan.household.manager).toEqual({ userId: alice.id, displayName: expect.any(String) });
    unsubscribe();
  });

  it("ignores the zone of a member and the manager's other preferences", async () => {
    const [, alice, bob] = await users(3);
    const { id } = await createHousehold(alice);
    await join(alice, bob);
    const { events, unsubscribe } = listen([householdTopic(id)]);
    await setZone(bob, "Asia/Tokyo");
    await request(app, "/api/v1/me/preferences", { method: "PATCH", body: { theme: "dark" }, cookie: alice.cookie });
    expect(events).toEqual([]);
    expect((await planOf(alice)).timezone).toBe("UTC");
    unsubscribe();
  });

  it("becomes the new manager's on a handover and when the manager's account goes", async () => {
    const [, alice, bob, carol] = await users(4);
    const { id } = await createHousehold(alice);
    await join(alice, bob);
    await join(alice, carol);
    await setZone(alice, "Europe/Berlin");
    await setZone(bob, "Asia/Tokyo");
    await setZone(carol, "America/New_York");
    const { events, unsubscribe } = listen([householdTopic(id)]);
    await callHousehold(alice, "/manager", "POST", { userId: bob.id });
    expect(events.map((event) => event.payload)).toEqual([{ resource: "household" }]);
    expect(await planOf(carol)).toMatchObject({ timezone: "Asia/Tokyo", household: { manager: { userId: bob.id } } });
    await deleteAccount(test.ctx, bob.id);
    expect(events).toHaveLength(2);
    expect((await planOf(carol)).timezone).toBe("Europe/Berlin");
    unsubscribe();
  });
});

describe("invites", () => {
  it("are created by the manager only", async () => {
    const [, alice, bob, carol] = await users(4);
    await createHousehold(alice);
    await join(alice, bob);
    expect((await callHousehold(bob, "/invites", "POST", {})).status).toBe(403);
    expect((await callHousehold(carol, "/invites", "POST", {})).status).toBe(404);
    expect((await callHousehold(bob, "/invites")).status).toBe(403);
    expect((await callHousehold(carol, "/invites")).status).toBe(404);
  });

  it("are stored hashed and returned once with a link", async () => {
    const [, alice] = await users(2);
    await createHousehold(alice);
    const sent = await invite(alice);
    expect(sent.link).toBe(`https://recipes.example.com/household/join?token=${sent.token}`);
    const row = test.ctx.db.select().from(householdInvites).get()!;
    expect(row.tokenHash).not.toContain(sent.token);
    const listed = (await jsonOf(await callHousehold(alice, "/invites"))).invites;
    expect(listed).toHaveLength(1);
    expect(JSON.stringify(listed)).not.toContain(sent.token);
  });

  it("show up for the invitee, who sees what they would join", async () => {
    const [, alice, bob, carol] = await users(4);
    await createHousehold(alice, { name: "Home" });
    const sent = await invite(alice, { userId: bob.id });
    const received = (await jsonOf(await callHousehold(bob, "/invites/received"))).invites as ReceivedHouseholdInvite[];
    expect(received).toEqual([expect.objectContaining({ id: sent.id, householdName: "Home", memberCount: 1 })]);
    expect(received[0].invitedBy).toBeString();
    expect((await jsonOf(await callHousehold(carol, "/invites/received"))).invites).toEqual([]);
  });

  it("are links or for a named account only while email is not set up", async () => {
    const [, alice, bob] = await users(3);
    await createHousehold(alice);
    const byEmail = await callHousehold(alice, "/invites", "POST", { email: bob.email });
    expect(byEmail.status).toBe(409);
    expect((await jsonOf(byEmail)).error).toBe("email_not_configured");
    expect((await callHousehold(alice, "/invites", "POST", {})).status).toBe(201);
    expect((await callHousehold(alice, "/invites", "POST", { userId: bob.id })).status).toBe(201);
  });

  it("can be aimed at an email address", async () => {
    withMail();
    const [, alice, carol] = await users(3);
    const bob = await createTestUser(test.ctx, { emailVerified: true });
    await createHousehold(alice);
    const sent = await invite(alice, { email: bob.email.toUpperCase() });
    expect((await jsonOf(await callHousehold(bob, "/invites/received"))).invites).toHaveLength(1);
    expect((await jsonOf(await callHousehold(carol, "/invites/received"))).invites).toEqual([]);
    expect((await callHousehold(carol, `/invites/${sent.id}/accept`, "POST", { confirm: true })).status).toBe(404);
    expect((await callHousehold(bob, `/invites/${sent.id}/accept`, "POST", { confirm: true })).status).toBe(200);
  });

  it("by email do not show the manager which account the address belongs to", async () => {
    withMail();
    const [, alice] = await users(2);
    const bob = await createTestUser(test.ctx, { emailVerified: true });
    test.ctx.db.update(userTable).set({ username: "zedbob" }).where(eq(userTable.id, bob.id)).run();
    await createHousehold(alice);
    const statusOf = async () => ((await jsonOf(await callHousehold(alice, "/invitees?query=zedbob"))).users as { status: string }[]).map((user) => user.status);
    const sent = await invite(alice, { email: bob.email });
    expect(sent).toMatchObject({ targetUserId: null, targetUser: null });
    // Neither the people search nor an invite by name may answer differently than before the invite by email
    expect(await statusOf()).toEqual(["invitable"]);
    expect((await callHousehold(alice, "/invites", "POST", { username: "zedbob" })).status).toBe(201);
    expect(await statusOf()).toEqual(["invited"]);
    expect((await callHousehold(alice, "/invites", "POST", { username: "zedbob" })).status).toBe(409);
    // The person is told about both, so the one by name is not left unannounced when the one by email is taken back
    const told = () => test.ctx.db.select().from(notifications).where(eq(notifications.userId, bob.id)).all();
    expect(told()).toHaveLength(2);
    expect((await callHousehold(alice, `/invites/${sent.id}`, "DELETE")).status).toBe(204);
    expect(told()).toHaveLength(1);
    expect((await jsonOf(await callHousehold(bob, "/invites/received"))).invites).toHaveLength(1);
  });

  it("aimed at an address without an account need that address verified by whoever signs up with it", async () => {
    withMail();
    const [, alice] = await users(2);
    await createHousehold(alice);
    const sent = await invite(alice, { email: "newcomer@example.com" });
    const mallory = await createTestUser(test.ctx, { email: "newcomer@example.com" });
    expect((await jsonOf(await callHousehold(mallory, "/invites/received"))).invites).toEqual([]);
    // The person whose address it is learns what is missing; anyone else just gets "not found"
    for (const response of [await callHousehold(mallory, `/invites/${sent.id}/accept`, "POST", { confirm: true }), await callHousehold(mallory, "/invites/accept", "POST", { token: sent.token, confirm: true }), await callHousehold(mallory, `/invites/lookup?token=${sent.token}`)]) {
      expect(response.status).toBe(403);
      expect((await jsonOf(response)).error).toBe("email_not_verified");
    }
    const carol = await createTestUser(test.ctx);
    expect((await callHousehold(carol, "/invites/accept", "POST", { token: sent.token, confirm: true })).status).toBe(404);
    test.ctx.db.update(userTable).set({ emailVerified: true }).where(eq(userTable.id, mallory.id)).run();
    expect((await jsonOf(await callHousehold(mallory, "/invites/received"))).invites).toHaveLength(1);
    expect((await callHousehold(mallory, `/invites/${sent.id}/accept`, "POST", { confirm: true })).status).toBe(200);
  });

  it("aimed at an address an unconfirmed account holds wait for whoever confirms it", async () => {
    withMail();
    const [, alice] = await users(2);
    const mallory = await createTestUser(test.ctx, { email: "victim@example.com" });
    await createHousehold(alice);
    const sent = await invite(alice, { email: "victim@example.com" });
    expect((await jsonOf(await callHousehold(mallory, "/invites/received"))).invites).toEqual([]);
    expect((await callHousehold(mallory, `/invites/${sent.id}/accept`, "POST", { confirm: true })).status).toBe(403);
    expect((await jsonOf(await request(app, "/api/v1/notifications", { cookie: mallory.cookie }))).items).toEqual([]);
    test.ctx.db.update(userTable).set({ emailVerified: true }).where(eq(userTable.id, mallory.id)).run();
    expect((await callHousehold(mallory, `/invites/${sent.id}/accept`, "POST", { confirm: true })).status).toBe(200);
  });

  it("by email answer the same whether the address has an account, an open invite or is a member's", async () => {
    withMail();
    const [, alice] = await users(2);
    const bob = await createTestUser(test.ctx, { emailVerified: true });
    const carol = await createTestUser(test.ctx, { emailVerified: true });
    await createHousehold(alice);
    await join(alice, carol);
    for (const email of ["nobody@example.com", bob.email, carol.email]) {
      expect((await callHousehold(alice, "/invites", "POST", { email })).status).toBe(201);
      expect((await callHousehold(alice, "/invites", "POST", { email })).status).toBe(201);
    }
    // Bob hears about it once; Carol is not offered an invite to the household she is in
    expect((await jsonOf(await request(app, "/api/v1/notifications", { cookie: bob.cookie }))).items).toHaveLength(1);
    expect((await jsonOf(await callHousehold(bob, "/invites/received"))).invites).toHaveLength(2);
    expect((await jsonOf(await callHousehold(carol, "/invites/received"))).invites).toEqual([]);
    expect((await jsonOf(await request(app, "/api/v1/notifications", { cookie: carol.cookie }))).items).toEqual([]);
  });

  it("aimed at a registered email stay with that account when the address moves", async () => {
    withMail();
    const [, alice, carol] = await users(3);
    const bob = await createTestUser(test.ctx, { emailVerified: true });
    await createHousehold(alice);
    const bobEmail = bob.email;
    const sent = await invite(alice, { email: bobEmail });
    expect(sent).toMatchObject({ targetUserId: null, targetEmail: bobEmail.toLowerCase() });
    test.ctx.db.update(userTable).set({ email: "bob-new@example.com" }).where(eq(userTable.id, bob.id)).run();
    test.ctx.db.update(userTable).set({ email: bobEmail }).where(eq(userTable.id, carol.id)).run();
    expect((await jsonOf(await callHousehold(carol, "/invites/received"))).invites).toEqual([]);
    expect((await callHousehold(carol, `/invites/${sent.id}/accept`, "POST", { confirm: true })).status).toBe(404);
    expect((await callHousehold(carol, "/invites/accept", "POST", { token: sent.token, confirm: true })).status).toBe(404);
    expect((await jsonOf(await callHousehold(bob, "/invites/received"))).invites).toHaveLength(1);
    expect((await callHousehold(bob, `/invites/${sent.id}/accept`, "POST", { confirm: true })).status).toBe(200);
  });

  it("needs a known user, or an email, not both, and not someone who is already a member", async () => {
    const [, alice, bob] = await users(3);
    await createHousehold(alice);
    expect((await callHousehold(alice, "/invites", "POST", { userId: "nobody" })).status).toBe(404);
    expect((await callHousehold(alice, "/invites", "POST", { userId: bob.id, email: bob.email })).status).toBe(400);
    expect((await callHousehold(alice, "/invites", "POST", { email: "not-an-email" })).status).toBe(400);
    expect((await callHousehold(alice, "/invites", "POST", { expiresInDays: 90 })).status).toBe(400);
    await join(alice, bob);
    expect((await callHousehold(alice, "/invites", "POST", { userId: bob.id })).status).toBe(409);
    expect((await callHousehold(alice, "/invites", "POST", { userId: "deleted-user" })).status).toBe(404);
  });

  it("can be aimed at a username, matched exactly in any case, and name the person in the list", async () => {
    const [, alice, bob] = await users(3);
    await createHousehold(alice);
    test.ctx.db.update(userTable).set({ displayName: "Bob B." }).where(eq(userTable.id, bob.id)).run();
    const sent = await invite(alice, { username: ` ${bob.username.toUpperCase()} ` });
    expect(sent).toMatchObject({ targetUserId: bob.id, targetUser: { userId: bob.id, username: bob.username, displayName: "Bob B.", avatarUrl: null }, targetEmail: null });
    expect((await jsonOf(await callHousehold(alice, "/invites"))).invites).toEqual([expect.objectContaining({ id: sent.id, targetUser: expect.objectContaining({ username: bob.username }) })]);
    expect((await jsonOf(await callHousehold(bob, "/invites/received"))).invites).toEqual([expect.objectContaining({ id: sent.id })]);
    expect((await callHousehold(alice, "/invites", "POST", { username: bob.username.slice(0, -1) })).status).toBe(404);
    expect((await callHousehold(alice, "/invites", "POST", { username: bob.username, email: bob.email })).status).toBe(400);
    expect((await callHousehold(alice, "/invites", "POST", { username: bob.username })).status).toBe(409);
  });

  it("notify the person invited by username", async () => {
    const [, alice, bob] = await users(3);
    await createHousehold(alice, { name: "Home" });
    const sent = await invite(alice, { username: bob.username });
    const notifications = (await jsonOf(await request(app, "/api/v1/notifications", { cookie: bob.cookie }))).items as { kind: string; data: Record<string, unknown> }[];
    expect(notifications).toEqual([expect.objectContaining({ kind: "household_invite", data: expect.objectContaining({ inviteId: sent.id, householdName: "Home" }) })]);
  });

  it("never name the account behind an email invite", async () => {
    withMail();
    const [, alice, bob] = await users(3);
    await createHousehold(alice);
    const sent = await invite(alice, { email: bob.email });
    expect(sent).toMatchObject({ targetUserId: null, targetUser: null });
    expect((await jsonOf(await callHousehold(alice, "/invites"))).invites[0]).toMatchObject({ targetUserId: null, targetUser: null });
  });

  it("are accepted only with an explicit confirmation", async () => {
    const [, alice, bob] = await users(3);
    await createHousehold(alice);
    const sent = await invite(alice, { userId: bob.id });
    for (const body of [undefined, {}, { confirm: false }, { confirm: "true" }, { confirm: 1 }]) {
      expect((await callHousehold(bob, `/invites/${sent.id}/accept`, "POST", body)).status).toBe(400);
    }
    expect((await callHousehold(bob, "/invites/accept", "POST", { token: sent.token })).status).toBe(400);
    expect(await mine(bob)).toBeNull();
    const accepted = await callHousehold(bob, `/invites/${sent.id}/accept`, "POST", { confirm: true });
    expect(accepted.status).toBe(200);
    const { household } = await jsonOf(accepted);
    expect(household.role).toBe("member");
    expect(household.members.map((member: { userId: string; role: string }) => [member.userId, member.role])).toEqual([
      [alice.id, "manager"],
      [bob.id, "member"],
    ]);
  });

  it("can be used with the link token, which a stranger may preview first", async () => {
    const [, alice, bob] = await users(3);
    await createHousehold(alice, { name: "Home" });
    const sent = await invite(alice);
    const preview = await callHousehold(bob, `/invites/lookup?token=${sent.token}`);
    expect((await jsonOf(preview)).invite).toMatchObject({ householdName: "Home", memberCount: 1 });
    expect((await callHousehold(bob, "/invites/lookup?token=wrong")).status).toBe(404);
    // A link invite is not listed for anyone and has no id route
    expect((await jsonOf(await callHousehold(bob, "/invites/received"))).invites).toEqual([]);
    expect((await callHousehold(bob, `/invites/${sent.id}/accept`, "POST", { confirm: true })).status).toBe(404);
    expect((await callHousehold(bob, "/invites/accept", "POST", { token: sent.token, confirm: true })).status).toBe(200);
    expect((await mine(bob))?.name).toBe("Home");
  });

  it("work once", async () => {
    const [, alice, bob, carol] = await users(4);
    await createHousehold(alice);
    const sent = await invite(alice);
    expect((await callHousehold(bob, "/invites/accept", "POST", { token: sent.token, confirm: true })).status).toBe(200);
    expect((await callHousehold(carol, "/invites/accept", "POST", { token: sent.token, confirm: true })).status).toBe(404);
    expect(await mine(carol)).toBeNull();
    expect((await callHousehold(carol, `/invites/lookup?token=${sent.token}`)).status).toBe(404);
  });

  it("expire", async () => {
    const [, alice, bob] = await users(3);
    await createHousehold(alice);
    const sent = await invite(alice, { userId: bob.id, expiresInDays: 1 });
    test.ctx.db.update(householdInvites).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(householdInvites.id, sent.id)).run();
    expect((await jsonOf(await callHousehold(bob, "/invites/received"))).invites).toEqual([]);
    expect((await callHousehold(bob, `/invites/${sent.id}/accept`, "POST", { confirm: true })).status).toBe(404);
    expect((await jsonOf(await callHousehold(alice, "/invites"))).invites).toEqual([]);
  });

  it("cannot be used by the wrong user", async () => {
    const [, alice, bob, carol] = await users(4);
    await createHousehold(alice);
    const sent = await invite(alice, { userId: bob.id });
    expect((await callHousehold(carol, `/invites/${sent.id}/accept`, "POST", { confirm: true })).status).toBe(404);
    expect((await callHousehold(carol, "/invites/accept", "POST", { token: sent.token, confirm: true })).status).toBe(404);
    expect((await callHousehold(carol, `/invites/${sent.id}/decline`, "POST")).status).toBe(404);
    expect(await mine(carol)).toBeNull();
    // The failed tries did not use it up
    expect((await callHousehold(bob, `/invites/${sent.id}/accept`, "POST", { confirm: true })).status).toBe(200);
  });

  it("are refused for someone who is in a household, and stay usable", async () => {
    const [, alice, bob, carol] = await users(4);
    await createHousehold(alice);
    await createHousehold(bob, { name: "Bob's" });
    const sent = await invite(alice, { userId: bob.id });
    const refused = await callHousehold(bob, `/invites/${sent.id}/accept`, "POST", { confirm: true });
    expect(refused.status).toBe(409);
    expect((await jsonOf(refused)).error).toBe("already_in_household");
    expect((await mine(bob))?.name).toBe("Bob's");
    await callHousehold(bob, "/leave", "POST");
    expect((await callHousehold(bob, `/invites/${sent.id}/accept`, "POST", { confirm: true })).status).toBe(200);
    expect((await callHousehold(carol, "/invites/lookup?token=x")).status).toBe(404);
  });

  it("can be declined by the invitee and revoked by the manager", async () => {
    const [, alice, bob, carol] = await users(4);
    await createHousehold(alice);
    const declined = await invite(alice, { userId: bob.id });
    expect((await callHousehold(bob, `/invites/${declined.id}/decline`, "POST")).status).toBe(204);
    expect((await jsonOf(await callHousehold(bob, "/invites/received"))).invites).toEqual([]);
    expect((await callHousehold(bob, `/invites/${declined.id}/accept`, "POST", { confirm: true })).status).toBe(404);

    const revoked = await invite(alice, { userId: carol.id });
    expect((await callHousehold(carol, `/invites/${revoked.id}`, "DELETE")).status).toBe(404);
    expect((await callHousehold(alice, `/invites/${revoked.id}`, "DELETE")).status).toBe(204);
    expect((await callHousehold(carol, `/invites/${revoked.id}/accept`, "POST", { confirm: true })).status).toBe(404);
    expect((await callHousehold(alice, `/invites/${revoked.id}`, "DELETE")).status).toBe(404);
  });

  it("of another household cannot be revoked", async () => {
    const [, alice, bob] = await users(3);
    await createHousehold(alice);
    await createHousehold(bob, { name: "Bob's" });
    const sent = await invite(alice);
    expect((await callHousehold(bob, `/invites/${sent.id}`, "DELETE")).status).toBe(404);
  });

  it("stop working when their creator is no longer the manager", async () => {
    const [, alice, bob, carol] = await users(4);
    await createHousehold(alice);
    await join(alice, bob);
    const sent = await invite(alice);
    await callHousehold(alice, "/manager", "POST", { userId: bob.id });
    expect((await callHousehold(carol, "/invites/accept", "POST", { token: sent.token, confirm: true })).status).toBe(404);
  });
});

describe("searching people to invite", () => {
  const search = (user: TestUser | undefined, query: string) => callHousehold(user, `/invitees?query=${encodeURIComponent(query)}`);
  const found = async (user: TestUser, query: string) => ((await jsonOf(await search(user, query))).users as { username: string; status: string }[]);
  const rename = (user: TestUser, username: string, displayName: string | null = null, name?: string) =>
    test.ctx.db.update(userTable).set({ username, displayName, ...(name ? { name } : {}) }).where(eq(userTable.id, user.id)).run();

  it("matches the start of a username and part of a shown name, any case, with name and avatar but no email", async () => {
    const [, alice, mia, emil, tim] = await users(5);
    await createHousehold(alice);
    rename(alice, "alice");
    rename(mia, "mia", "Mia Rossi");
    test.ctx.db.update(userTable).set({ image: "https://elsewhere.example.com/mia.png" }).where(eq(userTable.id, mia.id)).run();
    rename(emil, "emil", "Emil Miller");
    rename(tim, "tim-k", "Kai");
    const response = await search(alice, " @MI");
    expect(response.status).toBe(200);
    const body = await jsonOf(response);
    expect(body.users).toEqual([
      { userId: mia.id, username: "mia", displayName: "Mia Rossi", avatarUrl: null, status: "invitable" },
      { userId: emil.id, username: "emil", displayName: "Emil Miller", avatarUrl: null, status: "invitable" },
    ]);
    expect(JSON.stringify(body)).not.toContain("@example.com");
    // Part of a username that is not its start finds nobody, unless the name has it
    expect(await found(alice, "im")).toEqual([]);
    expect((await found(alice, "ka")).map((user) => user.username)).toEqual(["tim-k"]);
  });

  it("puts the exact username first, then username prefixes, then names, alphabetically within each", async () => {
    const [, alice, ann, anna, annabel, zed, bob] = await users(7);
    await createHousehold(alice);
    rename(alice, "alice");
    rename(annabel, "annabel", "Zoe");
    rename(anna, "anna", "Anna");
    rename(ann, "ann-b", "Ann B");
    rename(zed, "zed", "Hanna");
    rename(bob, "bob", "Joanna");
    expect((await found(alice, "anna")).map((user) => user.username)).toEqual(["anna", "annabel", "zed", "bob"]);
    expect((await found(alice, "ann")).map((user) => user.username)).toEqual(["ann-b", "anna", "annabel", "zed", "bob"]);
  });

  it("returns at most 8", async () => {
    const all = await users(11);
    const alice = all[1];
    await createHousehold(alice);
    all.slice(2).forEach((user, i) => rename(user, `cook-${i}`));
    expect(await found(alice, "cook")).toHaveLength(8);
  });

  it("needs 2 characters after trimming and the @", async () => {
    const [, alice] = await users(2);
    await createHousehold(alice);
    for (const query of ["", "m", " @m "]) {
      expect((await search(alice, query)).status).toBe(400);
    }
  });

  it("matches % and _ literally", async () => {
    const [, alice, under, plain, percent] = await users(5);
    await createHousehold(alice);
    rename(alice, "alice");
    rename(under, "a_b");
    rename(plain, "axb");
    rename(percent, "pct", "100% Chef");
    expect((await found(alice, "a_")).map((user) => user.username)).toEqual(["a_b"]);
    expect((await found(alice, "0%")).map((user) => user.username)).toEqual(["pct"]);
    expect(await found(alice, "%%")).toEqual([]);
  });

  it("never matches an email, and leaves out banned accounts and the deleted-user placeholder", async () => {
    const [, alice, bob] = await users(3);
    const banned = await createTestUser(test.ctx, { banned: true });
    await createHousehold(alice);
    rename(alice, "alice");
    rename(bob, "bob", "Bob", "Bob");
    test.ctx.db.update(userTable).set({ email: "zebra@example.com" }).where(eq(userTable.id, bob.id)).run();
    rename(banned, "banned-cook", "Banned Cook");
    expect(await found(alice, "zebra")).toEqual([]);
    expect(await found(alice, "example")).toEqual([]);
    expect(await found(alice, "banned")).toEqual([]);
    expect(await found(alice, "deleted")).toEqual([]);
    await deleteAccount(test.ctx, bob.id);
    expect(await found(alice, "bob")).toEqual([]);
  });

  it("says who is already a member or invited", async () => {
    const [, alice, bob, carol] = await users(4);
    await createHousehold(alice);
    rename(alice, "cook-alice", "Alice");
    rename(bob, "cook-bob", "Bob");
    rename(carol, "cook-carol", "Carol");
    await join(alice, bob);
    await invite(alice, { userId: carol.id });
    expect((await found(alice, "cook")).map((user) => [user.username, user.status])).toEqual([
      ["cook-alice", "member"],
      ["cook-bob", "member"],
      ["cook-carol", "invited"],
    ]);
  });

  it("is for the manager only", async () => {
    const [, alice, bob, carol] = await users(4);
    await createHousehold(alice);
    await join(alice, bob);
    expect((await search(undefined, "co")).status).toBe(401);
    expect((await search(bob, "co")).status).toBe(403);
    expect((await search(carol, "co")).status).toBe(404);
  });

  it("is rate limited per manager at 60 a minute, apart from invites by username", async () => {
    test.cleanup();
    test = createTestContext({ RISU_AUTH_RATE_LIMIT_ENABLED: "true" });
    app = createApp(test.ctx);
    const [, alice, bob] = await users(3);
    await createHousehold(alice);
    for (let i = 0; i < 60; i++) {
      expect((await search(alice, `nobody-${i}`)).status).toBe(200);
    }
    expect((await search(alice, "bo")).status).toBe(429);
    expect((await callHousehold(alice, "/invites", "POST", { username: bob.username })).status).toBe(201);
  });

  it("keeps invites by username exact and rate limited", async () => {
    test.cleanup();
    test = createTestContext({ RISU_AUTH_RATE_LIMIT_ENABLED: "true" });
    app = createApp(test.ctx);
    const [, alice, bob] = await users(3);
    await createHousehold(alice);
    expect((await callHousehold(alice, "/invites", "POST", { username: bob.username.slice(0, 4) })).status).toBe(404);
    for (let i = 0; i < 29; i++) {
      expect((await callHousehold(alice, "/invites", "POST", { username: `nobody-${i}` })).status).toBe(404);
    }
    expect((await callHousehold(alice, "/invites", "POST", { username: bob.username })).status).toBe(429);
    expect((await callHousehold(alice, "/invites", "POST", { userId: bob.id })).status).toBe(201);
  });
});

describe("members", () => {
  it("are removed by the manager only", async () => {
    const [, alice, bob, carol, dave] = await users(5);
    await createHousehold(alice);
    await join(alice, bob);
    await join(alice, carol);
    expect((await callHousehold(bob, `/members/${carol.id}`, "DELETE")).status).toBe(403);
    expect((await callHousehold(dave, `/members/${carol.id}`, "DELETE")).status).toBe(404);
    expect((await callHousehold(alice, `/members/${dave.id}`, "DELETE")).status).toBe(404);
    expect((await callHousehold(alice, `/members/${alice.id}`, "DELETE")).status).toBe(409);
    const removed = await callHousehold(alice, `/members/${carol.id}`, "DELETE");
    expect(removed.status).toBe(200);
    expect((await jsonOf(removed)).household.members).toHaveLength(2);
    expect(await mine(carol)).toBeNull();
  });

  it("can leave, and a manager hands over first unless they are alone", async () => {
    const [, alice, bob, carol] = await users(4);
    await createHousehold(alice);
    await join(alice, bob);
    await join(alice, carol);

    const blocked = await callHousehold(alice, "/leave", "POST");
    expect(blocked.status).toBe(409);
    expect((await jsonOf(blocked)).error).toBe("manager_must_hand_over");

    expect((await callHousehold(carol, "/leave", "POST")).status).toBe(204);
    expect(await mine(carol)).toBeNull();
    expect((await callHousehold(carol, "/leave", "POST")).status).toBe(404);

    expect((await callHousehold(bob, "/manager", "POST", { userId: alice.id })).status).toBe(403);
    expect((await callHousehold(alice, "/manager", "POST", { userId: carol.id })).status).toBe(404);
    expect((await callHousehold(alice, "/manager", "POST", { userId: alice.id })).status).toBe(404);
    const handed = await callHousehold(alice, "/manager", "POST", { userId: bob.id });
    expect(handed.status).toBe(200);
    expect((await mine(bob))?.role).toBe("manager");
    expect((await mine(alice))?.role).toBe("member");
    expect((await callHousehold(alice, "/invites", "POST", {})).status).toBe(403);

    expect((await callHousehold(alice, "/leave", "POST")).status).toBe(204);
    expect((await mine(bob))?.members).toHaveLength(1);
  });

  it("make the household go away when the last member leaves", async () => {
    const [, alice, bob] = await users(3);
    const household = await createHousehold(alice);
    await callHousehold(alice, "/invites", "POST", {});
    const list = activeListFor(test.ctx, alice.id);
    expect(list.ownerType).toBe("household");
    expect((await callHousehold(alice, "/leave", "POST")).status).toBe(204);
    expect(test.ctx.db.select().from(households).where(eq(households.id, household.id)).all()).toEqual([]);
    expect(test.ctx.db.select().from(householdMembers).all()).toEqual([]);
    expect(test.ctx.db.select().from(householdInvites).all()).toEqual([]);
    expect(test.ctx.db.select().from(shoppingLists).where(eq(shoppingLists.ownerId, household.id)).all()).toEqual([]);
    // Free to start again
    expect(await mine(alice)).toBeNull();
    await createHousehold(bob);
    await createHousehold(alice, { name: "Again" });
  });

  it("are handed to the longest-standing member when the manager deletes the account", async () => {
    const [, alice, bob, carol] = await users(4);
    await createHousehold(alice);
    await join(alice, bob);
    await join(alice, carol);
    await deleteAccount(test.ctx, alice.id);
    const household = await mine(bob);
    expect(household?.role).toBe("manager");
    expect(household?.members.map((member) => member.userId)).toEqual([bob.id, carol.id]);
    expect((await mine(carol))?.role).toBe("member");
  });

  it("show an avatar only when it is one of ours", async () => {
    const [, alice, bob] = await users(3);
    await createHousehold(alice);
    await join(alice, bob);
    test.ctx.db.update(userTable).set({ image: `/api/v1/images/avatars/${alice.id}?v=1` }).where(eq(userTable.id, alice.id)).run();
    test.ctx.db.update(userTable).set({ image: "https://idp.example.com/bob.png" }).where(eq(userTable.id, bob.id)).run();
    test.ctx.db.update(userTable).set({ displayName: "Bobby" }).where(eq(userTable.id, bob.id)).run();
    const members = (await mine(alice))!.members;
    expect(members.map((member) => member.avatarUrl)).toEqual([`/api/v1/images/avatars/${alice.id}?v=1`, null]);
    expect(members[1].displayName).toBe("Bobby");
  });
});

describe("what membership changes elsewhere", () => {
  it("switches the shopping list to the household's and back", async () => {
    const [, alice, bob] = await users(3);
    const own = activeListFor(test.ctx, bob.id);
    expect(own.ownerType).toBe("user");
    await createHousehold(alice);
    const shared = activeListFor(test.ctx, alice.id);
    await join(alice, bob);
    const inHousehold = activeListFor(test.ctx, bob.id);
    expect(inHousehold.id).toBe(shared.id);
    expect(inHousehold.id).not.toBe(own.id);
    const listBody = (await jsonOf(await request(app, "/api/v1/shopping-list", { cookie: bob.cookie }))) as ShoppingList;
    expect(listBody.id).toBe(shared.id);
    await callHousehold(bob, "/leave", "POST");
    expect(activeListFor(test.ctx, bob.id).id).toBe(own.id);
    expect(activeListFor(test.ctx, alice.id).id).toBe(shared.id);
  });

  it("makes household recipes visible and invisible", async () => {
    const [, alice, bob] = await users(3);
    const { id } = await createRecipe(app, alice, { visibility: "household" });
    const readAs = async (user: TestUser) => (await request(app, `/api/v1/recipes/${id}`, { cookie: user.cookie })).status;
    await createHousehold(alice);
    expect(await readAs(bob)).toBe(404);
    await join(alice, bob);
    expect(await readAs(bob)).toBe(200);
    await callHousehold(alice, `/members/${bob.id}`, "DELETE");
    expect(await readAs(bob)).toBe(404);
  });
});

describe("household recipes when their owner deletes the account", () => {
  const addRecipe = async (user: TestUser, visibility: string) => (await createRecipe(app, user, { title: `A ${visibility} soup`, visibility })).id;
  const owner = (id: string) => (test.ctx.db.$client.query("SELECT owner_id, visibility FROM recipes WHERE id = ?").get(id) as { owner_id: string; visibility: string } | null);
  const readAs = async (user: TestUser, id: string) => (await request(app, `/api/v1/recipes/${id}`, { cookie: user.cookie })).status;

  it("stay with the household: a member's go to the manager, private ones are deleted, public ones stay as the deleted user's", async () => {
    const [, alice, bob, carol] = await users(4);
    await createHousehold(alice);
    await join(alice, bob);
    await join(alice, carol);
    const shared = await addRecipe(carol, "household");
    const secret = await addRecipe(carol, "private");
    const open = await addRecipe(carol, "public");
    await deleteAccount(test.ctx, carol.id);
    expect(owner(shared)).toEqual({ owner_id: alice.id, visibility: "household" });
    expect(await readAs(bob, shared)).toBe(200);
    expect(owner(secret)).toBeNull();
    expect(owner(open)?.owner_id).toBe("deleted-user");
  });

  it("go to the longest-standing member when the manager deletes the account", async () => {
    const [, alice, bob, carol] = await users(4);
    await createHousehold(alice);
    await join(alice, bob);
    await join(alice, carol);
    const shared = await addRecipe(alice, "household");
    await deleteAccount(test.ctx, alice.id);
    expect(owner(shared)).toEqual({ owner_id: bob.id, visibility: "household" });
    expect(await readAs(carol, shared)).toBe(200);
    expect((await request(app, `/api/v1/recipes/${shared}`, { method: "PUT", cookie: bob.cookie, body: { title: "Mine now", language: "en", visibility: "household", amountsTo: { amount: 2, unit: "servings" }, ingredientCategories: [] } })).status).toBe(200);
  });

  it("are deleted when nobody else is in the household, or there is none", async () => {
    const [, alice, bob] = await users(3);
    await createHousehold(alice);
    const alone = await addRecipe(alice, "household");
    const noHousehold = await addRecipe(bob, "household");
    await deleteAccount(test.ctx, alice.id);
    await deleteAccount(test.ctx, bob.id);
    expect(owner(alone)).toBeNull();
    expect(owner(noHousehold)).toBeNull();
  });
});

describe("live events", () => {
  it("go to the household and the people who joined, with the household resource", async () => {
    const [, alice, bob] = await users(3);
    const household = await createHousehold(alice);
    const house = listen([householdTopic(household.id)]);
    const bobs = listen([userTopic(bob.id)]);
    const alices = listen([userTopic(alice.id)]);

    const sent = await invite(alice, { userId: bob.id });
    expect(bobs.events.map((event) => event.payload)).toEqual([{ resource: "householdInvites" }]);

    await callHousehold(bob, `/invites/${sent.id}/accept`, "POST", { confirm: true });
    expect(house.events.map((event) => [event.type, event.payload])).toEqual([["changed", { resource: "household" }]]);
    expect(bobs.events.at(-1)?.payload).toEqual({ resource: "householdMembership" });
    expect(alices.events).toEqual([]);

    await callHousehold(alice, "", "PATCH", { name: "Renamed" });
    expect(house.events).toHaveLength(2);
    // A rename reaches the household only: nobody has to reconnect
    expect(bobs.events).toHaveLength(2);

    await callHousehold(alice, `/members/${bob.id}`, "DELETE");
    expect(house.events).toHaveLength(3);
    expect(bobs.events.at(-1)).toMatchObject({ topic: userTopic(bob.id), payload: { resource: "householdMembership" } });
    house.unsubscribe();
    bobs.unsubscribe();
    alices.unsubscribe();
  });

  it("go to the rest when a member or the manager deletes their account", async () => {
    const [, alice, bob, carol] = await users(4);
    const household = await createHousehold(alice);
    await join(alice, bob);
    await join(alice, carol);
    const house = listen([householdTopic(household.id)]);
    await deleteAccount(test.ctx, carol.id);
    expect(house.events.map((event) => event.payload)).toEqual([{ resource: "household" }]);
    await deleteAccount(test.ctx, alice.id);
    expect(house.events).toHaveLength(2);
    house.unsubscribe();
  });

  it("go to the leaver and the rest, and to the creator of a household", async () => {
    const [, alice, bob] = await users(3);
    const creating = listen([userTopic(alice.id)]);
    const household = await createHousehold(alice);
    expect(creating.events.map((event) => event.payload)).toEqual([{ resource: "householdMembership" }]);
    await join(alice, bob);
    const house = listen([householdTopic(household.id)]);
    const leaving = listen([userTopic(bob.id)]);
    await callHousehold(bob, "/leave", "POST");
    expect(house.events).toHaveLength(1);
    expect(leaving.events.map((event) => event.payload)).toEqual([{ resource: "householdMembership" }]);
    for (const subscription of [creating, house, leaving]) {
      subscription.unsubscribe();
    }
  });
});
