import type { Notification, NotificationData, NotificationKind, NotificationList, NotificationPreferences } from "@risu/shared/notification";
import type { TestUser } from "../test/authHelpers";
import { userTopic } from "@risu/shared/live";
import { notificationKinds } from "@risu/shared/notification";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";
import { createApp } from "../app";
import { notificationPreferences, notifications, user as userTable, webhooks } from "../db/schema";
import { deleteAccount } from "../lib/auth/account/accounts";
import { createInvite } from "../lib/invites/invites";
import { notify } from "../lib/notifications/notify";
import { getPreferences } from "../lib/notifications/preferences";
import { call, createPublicRecipe } from "../test/apiHelpers";
import { createTestUser, jsonOf, testOrigin, testPassword } from "../test/authHelpers";
import { createTestContext } from "../test/createTestContext";
import { listen } from "../test/liveHelpers";

let test: ReturnType<typeof createTestContext>;
let app: ReturnType<typeof createApp>;

const smtp = { RISU_EMAIL_SMTP_HOST: "smtp.example.com", RISU_EMAIL_FROM: "Recipes <recipes@example.com>" };

function start(env: Record<string, string> = {}) {
  test?.cleanup();
  test = createTestContext(env);
  app = createApp(test.ctx);
}

beforeEach(() => start());

afterEach(() => {
  test.cleanup();
});
const flushMail = () => test.mail.settled();

async function people() {
  // The first account of a fresh instance is the admin
  // Mails go to confirmed addresses only
  const admin = await createTestUser(test.ctx, { emailVerified: true });
  const owner = await createTestUser(test.ctx, { emailVerified: true });
  const fan = await createTestUser(test.ctx, { emailVerified: true });
  return { admin, owner, fan };
}

async function listOf(user: TestUser, query = ""): Promise<NotificationList> {
  const response = await call(app, user, `/notifications${query}`);
  expect(response.status).toBe(200);
  return jsonOf(response);
}

async function setPreferences(user: TestUser, kinds: Record<string, { inApp?: boolean; email?: boolean }>) {
  const response = await call(app, user, "/notifications/preferences", { method: "PATCH", body: { kinds } });
  expect(response.status).toBe(200);
  return (await jsonOf(response)) as NotificationPreferences;
}

describe("who may use the notification routes", () => {
  it.each([
    ["GET", "/notifications"],
    ["GET", "/notifications/unread-count"],
    ["GET", "/notifications/preferences"],
    ["PATCH", "/notifications/preferences"],
    ["POST", "/notifications/read-all"],
    ["POST", "/notifications/some-id/read"],
    ["DELETE", "/notifications/some-id"],
  ])("%s %s: 401 for visitors and 403 for banned users", async (method, path) => {
    expect((await call(app, undefined, path, { method, body: {} })).status).toBe(401);
    const banned = await createTestUser(test.ctx, { banned: true });
    expect((await call(app, banned, path, { method, body: {} })).status).toBe(403);
  });
});

describe("triggers", () => {
  it("tells the owner when someone asks to make a saved recipe public again", async () => {
    const { owner, fan } = await people();
    const recipe = await createPublicRecipe(app, owner, "Plum cake");
    await call(app, fan, `/recipes/${recipe.id}/save`, { method: "PUT" });
    // Not available anymore, so the fan may ask (a deleted recipe cannot come back, so it is made private here)
    test.ctx.db.$client.query("UPDATE recipes SET visibility = 'private' WHERE id = ?").run(recipe.id);
    expect((await call(app, fan, `/saved/${recipe.id}/request-public`, { method: "POST" })).status).toBe(201);
    const [item] = (await listOf(owner)).items;
    expect(item).toMatchObject({ kind: "public_request", readAt: null, data: { recipeId: recipe.id, title: "Plum cake", requesterName: fan.email.split("@")[0] } });
    expect((await listOf(fan)).items).toHaveLength(0);
  });

  it("tells a user who is invited to a household, and the inviter when they join", async () => {
    const { owner, fan } = await people();
    const other = await createTestUser(test.ctx);
    await call(app, owner, "/household", { body: { name: "Home" } });
    const sent = (await jsonOf(await call(app, owner, "/household/invites", { body: { userId: fan.id } }))).invite;
    const [invited] = (await listOf(fan)).items;
    expect(invited).toMatchObject({ kind: "household_invite", data: { inviteId: sent.id, householdName: "Home", inviterName: owner.email.split("@")[0] } });
    expect((await listOf(other)).items).toHaveLength(0);
    expect((await listOf(owner)).items).toHaveLength(0);
    expect((await call(app, fan, `/household/invites/${sent.id}/accept`, { body: { confirm: true } })).status).toBe(200);
    expect((await listOf(owner)).items[0]).toMatchObject({ kind: "invite_accepted", data: { via: "household", householdName: "Home", userName: fan.email.split("@")[0] } });
  });

  it("tells an invitee by email address when an account with that address exists, but not link-only invites", async () => {
    start(smtp);
    const { owner } = await people();
    const fan = await createTestUser(test.ctx, { emailVerified: true });
    const unconfirmed = await createTestUser(test.ctx);
    await call(app, owner, "/household", { body: { name: "Home" } });
    await call(app, owner, "/household/invites", { body: {} });
    expect((await listOf(fan)).items).toHaveLength(0);
    await call(app, owner, "/household/invites", { body: { email: fan.email } });
    expect((await listOf(fan)).items.map((item) => item.kind)).toEqual(["household_invite"]);
    // An account that has not confirmed the address may not own it
    expect((await call(app, owner, "/household/invites", { body: { email: unconfirmed.email } })).status).toBe(201);
    expect((await listOf(unconfirmed)).items).toHaveLength(0);
  });

  it("tells the admin who sent an instance invite when someone signs up with it", async () => {
    start({ RISU_DEFAULTS_REGISTRATION: "invite" });
    const admin = await createTestUser(test.ctx);
    const { link } = createInvite(test.ctx, { createdBy: admin.id });
    const response = await app.request("/api/auth/sign-up/email", {
      method: "POST",
      headers: { "content-type": "application/json", "origin": testOrigin, "x-invite-token": new URL(link).searchParams.get("invite")! },
      body: JSON.stringify({ email: "newbie@example.com", password: testPassword, name: "newbie" }),
    });
    expect(response.status).toBe(200);
    expect((await listOf(admin)).items[0]).toMatchObject({ kind: "invite_accepted", data: { via: "instance", userName: "newbie" } });
  });

  it("does not tell an invitee again while their invite to the household is open", async () => {
    start(smtp);
    const { owner } = await people();
    const fan = await createTestUser(test.ctx, { emailVerified: true });
    await call(app, owner, "/household", { body: { name: "Home" } });
    const first = (await jsonOf(await call(app, owner, "/household/invites", { body: { userId: fan.id } }))).invite;
    expect((await call(app, owner, "/household/invites", { body: { userId: fan.id } })).status).toBe(409);
    expect((await listOf(fan)).items).toHaveLength(1);
    expect((await jsonOf(await call(app, owner, "/household/invites"))).invites).toHaveLength(1);
    // Once it is declined (or revoked or expired), a new one may go out; the declined one's notification is gone
    expect((await call(app, fan, `/household/invites/${first.id}/decline`, { method: "POST" })).status).toBe(204);
    expect((await listOf(fan)).items).toHaveLength(0);
    expect((await call(app, owner, "/household/invites", { body: { userId: fan.id } })).status).toBe(201);
    expect((await listOf(fan)).items).toHaveLength(1);
    // By email the manager is not told that the person already has one, but the person is not told twice
    expect((await call(app, owner, "/household/invites", { body: { email: fan.email } })).status).toBe(201);
    expect((await listOf(fan)).items).toHaveLength(1);
    expect((await jsonOf(await call(app, owner, "/household/invites"))).invites).toHaveLength(2);
  });

  it("takes an invite's notification away once the invite is revoked, used, handed over or gone", async () => {
    const { owner, fan } = await people();
    const carol = await createTestUser(test.ctx);
    const dave = await createTestUser(test.ctx);
    await call(app, owner, "/household", { body: { name: "Home" } });
    const unread = async (user: TestUser) => (await listOf(user)).unread;
    const inviteTo = async (user: TestUser) => (await jsonOf(await call(app, owner, "/household/invites", { body: { userId: user.id } }))).invite as { id: string };

    const revoked = await inviteTo(fan);
    expect(await unread(fan)).toBe(1);
    const events = listen(test.ctx, [userTopic(fan.id)]);
    expect((await call(app, owner, `/household/invites/${revoked.id}`, { method: "DELETE" })).status).toBe(204);
    expect((await listOf(fan)).items).toEqual([]);
    expect(events).toContainEqual(expect.objectContaining({ type: "changed", payload: { resource: "notifications", unread: 0 } }));

    const accepted = await inviteTo(fan);
    expect((await call(app, fan, `/household/invites/${accepted.id}/accept`, { body: { confirm: true } })).status).toBe(200);
    expect((await listOf(fan)).items).toEqual([]);

    await inviteTo(carol);
    expect(await unread(carol)).toBe(1);
    expect((await call(app, owner, "/household/manager", { body: { userId: fan.id } })).status).toBeLessThan(300);
    expect((await listOf(carol)).items).toEqual([]);

    // The manager's account goes, and with it the invites they sent
    const pending = (await jsonOf(await call(app, fan, "/household/invites", { body: { userId: dave.id } }))).invite as { id: string };
    expect(pending.id).toBeTruthy();
    expect(await unread(dave)).toBe(1);
    await deleteAccount(test.ctx, fan.id);
    expect((await listOf(dave)).items).toEqual([]);
  });

  it("tells the admins (not the reporter) about a new report and the reporter when it is closed", async () => {
    const { admin, owner, fan } = await people();
    const second = await createTestUser(test.ctx, { role: "admin" });
    const recipe = await createPublicRecipe(app, owner, "Plum cake");
    await call(app, fan, "/reports", { body: { targetType: "recipe", targetId: recipe.id, reason: "spam" } });
    for (const reviewer of [admin, second]) {
      expect((await listOf(reviewer)).items[0]).toMatchObject({ kind: "report_new", data: { targetId: recipe.id, title: "Plum cake", reason: "spam" } });
    }
    expect((await listOf(owner)).items).toHaveLength(0);
    expect((await listOf(fan)).items).toHaveLength(0);
    const reportId = (await listOf(admin)).items[0]!.data as { reportId: string };
    expect((await call(app, admin, `/admin/reports/${reportId.reportId}/dismiss`, { method: "POST" })).status).toBe(200);
    expect((await listOf(fan)).items[0]).toMatchObject({ kind: "report_resolved", data: { title: "Plum cake", resolution: "dismissed" } });
    expect((await listOf(owner)).items).toHaveLength(0);
  });

  it("tells the reporter that a suspension was handled, not that the owner was suspended", async () => {
    const { admin, owner, fan } = await people();
    const recipe = await createPublicRecipe(app, owner, "Plum cake");
    await call(app, fan, "/reports", { body: { targetType: "recipe", targetId: recipe.id, reason: "spam" } });
    const { reportId } = (await listOf(admin)).items[0]!.data as { reportId: string };
    expect((await call(app, admin, `/admin/reports/${reportId}/suspend-owner`, { method: "POST" })).status).toBe(200);
    const [resolved] = (await listOf(fan)).items;
    expect(resolved).toMatchObject({ kind: "report_resolved", data: { title: "Plum cake", resolution: "resolved" } });
    expect(JSON.stringify(resolved)).not.toContain("suspended");
  });

  it("does not tell an admin who reports something about their own report", async () => {
    const { admin, owner } = await people();
    const recipe = await createPublicRecipe(app, owner, "Plum cake");
    await call(app, admin, "/reports", { body: { targetType: "recipe", targetId: recipe.id, reason: "spam" } });
    expect((await listOf(admin)).items).toHaveLength(0);
  });

  it("gives banned users nothing", async () => {
    const { owner } = await people();
    test.ctx.db.update(userTable).set({ banned: true }).where(eq(userTable.id, owner.id)).run();
    notify(test.ctx, [owner.id, "missing", "deleted-user"], "invite_accepted", { via: "instance", userName: "x" });
    expect(test.ctx.db.select().from(notifications).all()).toHaveLength(0);
  });
});

describe("preferences", () => {
  it("starts with in-app on and email off, admin kinds only for admins", async () => {
    const { admin, owner } = await people();
    const forOwner: NotificationPreferences = await jsonOf(await call(app, owner, "/notifications/preferences"));
    expect(forOwner.emailAvailable).toBe(false);
    expect(forOwner.kinds.public_request).toEqual({ inApp: true, email: false });
    expect(forOwner.kinds.report_new).toBeUndefined();
    const forAdmin: NotificationPreferences = await jsonOf(await call(app, admin, "/notifications/preferences"));
    expect(forAdmin.kinds.report_new).toEqual({ inApp: true, email: false });
  });

  it("lists paused webhooks only for someone with a webhook, and keeps a choice made before the first one", async () => {
    const { owner } = await people();
    const before: NotificationPreferences = await jsonOf(await call(app, owner, "/notifications/preferences"));
    expect(before.kinds.webhook_paused).toBeUndefined();
    // A choice made before the first webhook is kept and shows once there is one
    const saved = await setPreferences(owner, { webhook_paused: { email: true } });
    expect(saved.kinds.webhook_paused).toBeUndefined();
    test.ctx.db.insert(webhooks).values({ userId: owner.id, url: "https://hooks.example.com/risu", events: ["recipe.created"], secret: "s" }).run();
    const after: NotificationPreferences = await jsonOf(await call(app, owner, "/notifications/preferences"));
    expect(after.kinds.webhook_paused).toEqual({ inApp: true, email: true });
  });

  it("lists new communities only where they are switched on", async () => {
    const { owner } = await people();
    const user = { id: owner.id, role: "user" };
    const kindsWhen = (enabled: boolean) => Object.keys(getPreferences({ ...test.ctx, config: { ...test.ctx.config, communities: { ...test.ctx.config.communities, enabled } } }, user).kinds);
    expect(kindsWhen(true)).toContain("community_joined");
    expect(kindsWhen(false)).not.toContain("community_joined");
  });

  it("keeps what was not changed and rejects unknown kinds", async () => {
    const { owner } = await people();
    await setPreferences(owner, { household_invite: { email: true } });
    const changed = await setPreferences(owner, { household_invite: { inApp: false } });
    expect(changed.kinds.household_invite).toEqual({ inApp: false, email: true });
    expect(changed.kinds.public_request).toEqual({ inApp: true, email: false });
    expect((await call(app, owner, "/notifications/preferences", { method: "PATCH", body: { kinds: { gossip: { email: true } } } })).status).toBe(400);
    expect((await call(app, owner, "/notifications/preferences", { method: "PATCH", body: { kinds: {} } })).status).toBe(400);
  });

  it("creates nothing for a kind that is switched off in-app", async () => {
    const { owner, fan } = await people();
    await setPreferences(fan, { household_invite: { inApp: false } });
    await call(app, owner, "/household", { body: { name: "Home" } });
    await call(app, owner, "/household/invites", { body: { userId: fan.id } });
    expect((await listOf(fan)).items).toHaveLength(0);
    expect(test.ctx.db.select().from(notificationPreferences).all()).toHaveLength(1);
  });
});

describe("email", () => {
  async function inviteWithEmail(prefs: { email?: boolean; inApp?: boolean }, locale?: string) {
    const { owner, fan } = await people();
    // Sign-up sends verification mails too
    test.mail.sent.length = 0;
    if (locale) {
      test.ctx.db.update(userTable).set({ locale }).where(eq(userTable.id, fan.id)).run();
    }
    await setPreferences(fan, { household_invite: prefs });
    await call(app, owner, "/household", { body: { name: "Home" } });
    await call(app, owner, "/household/invites", { body: { userId: fan.id } });
    await flushMail();
    return fan;
  }

  it("sends a mail in the user's language when email is on and SMTP is set up", async () => {
    start(smtp);
    const fan = await inviteWithEmail({ email: true }, "de");
    expect(test.mail.sent).toHaveLength(1);
    expect(test.mail.sent[0]).toMatchObject({ to: fan.email });
    expect(test.mail.sent[0]!.subject).toContain("hat dich in den Haushalt Home eingeladen");
    expect(test.mail.sent[0]!.text).toContain("https://recipes.example.com/notifications");
    expect((await listOf(fan)).items).toHaveLength(1);
  });

  it("sends no mail to an address nobody confirmed, whatever the account chose", async () => {
    start(smtp);
    const { owner } = await people();
    const stranger = await createTestUser(test.ctx);
    test.mail.sent.length = 0;
    await setPreferences(stranger, { household_invite: { email: true } });
    await call(app, owner, "/household", { body: { name: "Your account is locked, see evil.example" } });
    await call(app, owner, "/household/invites", { body: { userId: stranger.id } });
    await flushMail();
    expect(test.mail.sent).toHaveLength(0);
    expect((await listOf(stranger)).items).toHaveLength(1);
  });

  it("sends English mail by default and can send mail without an in-app entry", async () => {
    start(smtp);
    const fan = await inviteWithEmail({ email: true, inApp: false });
    expect(test.mail.sent[0]!.subject).toContain("invited you to the household Home");
    expect((await listOf(fan)).items).toHaveLength(0);
  });

  const cases: Array<[NotificationKind, NotificationData, subject: string, path: string]> = [
    ["public_request", { recipeId: "r1", title: "Plum cake", requesterName: "Fan" }, "Fan asks you to make Plum cake public", "/notifications"],
    ["household_invite", { inviteId: "i1", householdName: "Home", inviterName: "Owner" }, "invited you to the household Home", "/notifications"],
    ["invite_accepted", { via: "household", userName: "Newbie", householdName: "Home" }, "Newbie accepted your invite", "/notifications"],
    ["report_new", { reportId: "rep1", targetType: "recipe", targetId: "r1", title: "Plum cake", reason: "spam" }, "New report: Plum cake", "/admin/reports"],
    ["report_resolved", { targetType: "recipe", targetId: "r1", title: "Plum cake", resolution: "made_private" }, "Your report about Plum cake was handled", "/notifications"],
    ["report_resolved", { targetType: "recipe", targetId: "r1", title: "Plum cake", resolution: "target_gone" }, "Your report about Plum cake is closed", "/notifications"],
    ["webhook_paused", { webhookId: "w1", host: "hooks.example.com" }, "Your webhook to hooks.example.com was paused", "/settings/webhooks"],
    ["community_joined", { communityId: "c1", communityName: "Family kitchen", otherServers: 2 }, "Family kitchen", "/discover"],
  ];

  it.each(cases)("sends a %s mail with its own text and link", async (kind, data, subject, path) => {
    start(smtp);
    const { admin } = await people();
    await setPreferences(admin, { [kind]: { email: true } });
    test.mail.sent.length = 0;
    notify(test.ctx, [admin.id], kind, data as never);
    await flushMail();
    expect(test.mail.sent).toHaveLength(1);
    expect(test.mail.sent[0]!.subject).toContain(subject);
    expect(test.mail.sent[0]!.text).toContain(`https://recipes.example.com${path}`);
  });

  it("has a mail for every kind", () => {
    expect(new Set(cases.map(([kind]) => kind))).toEqual(new Set(notificationKinds));
  });

  it("sends nothing while email is off", async () => {
    start(smtp);
    await inviteWithEmail({ inApp: true });
    expect(test.mail.sent).toHaveLength(0);
  });

  it("sends nothing without SMTP, even when the user switched email on", async () => {
    const fan = await inviteWithEmail({ email: true });
    expect(test.mail.sent).toHaveLength(0);
    expect((await listOf(fan)).items).toHaveLength(1);
  });

  it("keeps the notification when delivery fails", async () => {
    start(smtp);
    const { owner, fan } = await people();
    await setPreferences(fan, { household_invite: { email: true } });
    test.mail.failNext();
    await call(app, owner, "/household", { body: { name: "Home" } });
    expect((await call(app, owner, "/household/invites", { body: { userId: fan.id } })).status).toBe(201);
    await flushMail();
    expect((await listOf(fan)).items).toHaveLength(1);
  });

  it("names the report reason in the admin's language, not as a code", async () => {
    start(smtp);
    const { admin, owner, fan } = await people();
    test.ctx.db.update(userTable).set({ locale: "de" }).where(eq(userTable.id, admin.id)).run();
    await setPreferences(admin, { report_new: { email: true } });
    const recipe = await createPublicRecipe(app, owner, "Plum cake");
    test.mail.sent.length = 0;
    expect((await call(app, fan, "/reports", { body: { targetType: "recipe", targetId: recipe.id, reason: "offensive" } })).status).toBe(201);
    await flushMail();
    expect(test.mail.sent).toHaveLength(1);
    expect(test.mail.sent[0]!.text).toContain("Jemand hat Plum cake gemeldet (Anstößig).");
    expect(test.mail.sent[0]!.text).not.toContain("offensive");
  });

  it("does not say the admins looked at a report that closed because the recipe went away", async () => {
    start(smtp);
    const { owner, fan } = await people();
    await setPreferences(fan, { report_resolved: { email: true } });
    const recipe = await createPublicRecipe(app, owner, "Plum cake");
    expect((await call(app, fan, "/reports", { body: { targetType: "recipe", targetId: recipe.id, reason: "spam" } })).status).toBe(201);
    test.mail.sent.length = 0;
    expect((await call(app, owner, `/recipes/${recipe.id}`, { method: "DELETE" })).status).toBe(204);
    await flushMail();
    expect(test.mail.sent).toHaveLength(1);
    expect(test.mail.sent[0]!.text).toContain("Plum cake is not available anymore, so your report is closed.");
    expect(test.mail.sent[0]!.text).not.toContain("admins looked");
  });

  it("tells email availability in the preferences", async () => {
    start(smtp);
    const { owner } = await people();
    expect(((await jsonOf(await call(app, owner, "/notifications/preferences"))) as NotificationPreferences).emailAvailable).toBe(true);
  });
});

describe("list, read and delete", () => {
  function seed(userId: string, count: number) {
    for (let index = 0; index < count; index++) {
      test.ctx.db
        .insert(notifications)
        .values({ userId, kind: "invite_accepted", data: { via: "instance", userName: `User ${index}` }, createdAt: new Date(Date.now() - (count - index) * 1000) })
        .run();
    }
  }

  it("lists newest first, pages, and counts unread whatever the filter", async () => {
    const { owner } = await people();
    seed(owner.id, 5);
    const first = await listOf(owner, "?pageSize=2");
    expect(first).toMatchObject({ total: 5, page: 1, pageSize: 2, unread: 5 });
    expect(first.items.map((item) => (item.data as { userName: string }).userName)).toEqual(["User 4", "User 3"]);
    const last = await listOf(owner, "?pageSize=2&page=3");
    expect(last.items.map((item) => (item.data as { userName: string }).userName)).toEqual(["User 0"]);
    expect((await jsonOf(await call(app, owner, "/notifications/unread-count"))).unread).toBe(5);
  });

  it("marks one read, filters unread, marks all read and deletes", async () => {
    const { owner, fan } = await people();
    seed(owner.id, 3);
    seed(fan.id, 1);
    const [newest, middle] = (await listOf(owner)).items as Notification[];
    const read = await call(app, owner, `/notifications/${newest!.id}/read`, { method: "POST" });
    expect(await jsonOf(read)).toEqual({ unread: 2 });
    expect((await call(app, owner, `/notifications/${newest!.id}/read`, { method: "POST" })).status).toBe(200);
    const unread = await listOf(owner, "?unread=true");
    expect(unread.total).toBe(2);
    expect(unread.items.every((item) => item.readAt === null)).toBe(true);
    expect((await listOf(owner)).items[0]!.readAt).not.toBeNull();
    expect(await jsonOf(await call(app, owner, `/notifications/${middle!.id}`, { method: "DELETE" }))).toEqual({ unread: 1 });
    expect((await listOf(owner)).total).toBe(2);
    expect(await jsonOf(await call(app, owner, "/notifications/read-all", { method: "POST" }))).toEqual({ unread: 0 });
    expect((await listOf(fan)).unread).toBe(1);
  });

  it("answers 404 for other people's and unknown notifications", async () => {
    const { owner, fan } = await people();
    seed(fan.id, 1);
    const id = (await listOf(fan)).items[0]!.id;
    expect((await call(app, owner, `/notifications/${id}/read`, { method: "POST" })).status).toBe(404);
    expect((await call(app, owner, `/notifications/${id}`, { method: "DELETE" })).status).toBe(404);
    expect((await call(app, owner, "/notifications/missing/read", { method: "POST" })).status).toBe(404);
    expect((await listOf(fan)).unread).toBe(1);
  });
});

describe("live updates", () => {
  it("publishes the unread count to the user's topic on new, read and deleted notifications", async () => {
    const { owner, fan } = await people();
    const events = listen(test.ctx, [userTopic(owner.id)]);
    notify(test.ctx, [owner.id], "invite_accepted", { via: "instance", userName: "A" });
    notify(test.ctx, [owner.id], "invite_accepted", { via: "instance", userName: "B" });
    notify(test.ctx, [fan.id], "invite_accepted", { via: "instance", userName: "C" });
    expect(events.map((event) => event.payload)).toEqual([
      { resource: "notifications", unread: 1 },
      { resource: "notifications", unread: 2 },
    ]);
    const id = (await listOf(owner)).items[0]!.id;
    await call(app, owner, `/notifications/${id}/read`, { method: "POST" });
    await call(app, owner, "/notifications/read-all", { method: "POST" });
    expect(events.slice(2).map((event) => event.payload)).toEqual([
      { resource: "notifications", unread: 1 },
      { resource: "notifications", unread: 0 },
    ]);
  });
});

describe("account deletion", () => {
  it("removes the user's notifications and preferences", async () => {
    const { owner, fan } = await people();
    await setPreferences(owner, { public_request: { email: true } });
    notify(test.ctx, [owner.id, fan.id], "invite_accepted", { via: "instance", userName: "A" });
    await deleteAccount(test.ctx, owner.id);
    const rows = test.ctx.db.select().from(notifications).all();
    expect(rows.map((row) => row.userId)).toEqual([fan.id]);
    expect(test.ctx.db.select().from(notificationPreferences).all()).toHaveLength(0);
  });
});
