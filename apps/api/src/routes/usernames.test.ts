import type { UserProfile } from "@risu/shared/user";
import { afterEach, describe, expect, it, spyOn } from "bun:test";
import { eq } from "drizzle-orm";
import { createApp } from "../app";
import { user as userTable } from "../db/schema";
import { ensureDeletedUser } from "../lib/auth/deletedUser";
import { rateLimits } from "../lib/auth/rateLimits";
import { updateSettings } from "../lib/instance/settings";
import { createInvite, findInviteByToken } from "../lib/invites/invites";
import * as usernames from "../lib/users/usernames";
import { createTestUser, jsonOf, request, testPassword } from "../test/authHelpers";
import { createTestContext } from "../test/createTestContext";

let test: ReturnType<typeof createTestContext>;

afterEach(() => {
  test?.cleanup();
});

type App = ReturnType<typeof createApp>;
let current: App;

async function setup(env: Record<string, string> = {}) {
  test?.cleanup();
  test = createTestContext({ RISU_DEFAULTS_REGISTRATION: "open", ...env });
  const admin = await createTestUser(test.ctx, { email: "admin@example.com" });
  return { app: createApp(test.ctx), admin };
}

function signUp(app: App, body: { email: string; name?: string; username?: string }, inviteToken?: string) {
  return request(app, "/api/auth/sign-up/email", {
    body: { password: testPassword, name: body.email.split("@")[0], ...body },
    headers: inviteToken ? { "x-invite-token": inviteToken } : undefined,
  });
}

const usernameOf = (email: string) => (test.ctx.db.$client.query("SELECT username FROM user WHERE email = ?").get(email) as { username: string } | null)?.username;
const setUsername = (id: string, username: string) => test.ctx.db.update(userTable).set({ username }).where(eq(userTable.id, id)).run();
const patchProfile = (cookie: string, body: unknown) => request(current, "/api/v1/me/profile", { method: "PATCH", cookie, body });
const available = (name: string, cookie?: string, peerIp?: string) => request(current, `/api/v1/users/username-available?username=${encodeURIComponent(name)}`, { cookie, peerIp });
const profileByUsername = (name: string, cookie?: string) => request(current, `/api/v1/users/by-username/${encodeURIComponent(name)}/profile`, { cookie });

describe("signing up with a username", () => {
  it("stores the chosen username in lower case", async () => {
    current = (await setup()).app;
    const response = await signUp(current, { email: "anna@example.com", name: "Anna", username: "  Anna_W " });
    expect(response.status).toBe(200);
    expect(usernameOf("anna@example.com")).toBe("anna_w");
  });

  it("refuses an invalid, reserved or taken username (in any case), and creates nothing", async () => {
    const { app: created } = await setup();
    current = created;
    await signUp(current, { email: "anna@example.com", username: "anna" });
    const cases: Array<[string, number, string]> = [
      ["a b", 400, "USERNAME_INVALID"],
      ["ab", 400, "USERNAME_INVALID"],
      ["-anna", 400, "USERNAME_INVALID"],
      ["Admin", 400, "USERNAME_RESERVED"],
      ["settings", 400, "USERNAME_RESERVED"],
      ["deleted-user", 400, "USERNAME_RESERVED"],
      ["ANNA", 409, "USERNAME_TAKEN"],
    ];
    for (const [username, status, code] of cases) {
      const response = await signUp(current, { email: "second@example.com", username });
      expect(response.status, username).toBe(status);
      expect((await jsonOf(response)).code, username).toBe(code);
    }
    expect(usernameOf("second@example.com")).toBeUndefined();
  });

  it("makes one from the name when none is given, numbered when taken", async () => {
    current = (await setup()).app;
    await signUp(current, { email: "one@example.com", name: "Jürgen Müller" });
    await signUp(current, { email: "two@example.com", name: "Jürgen Müller" });
    await signUp(current, { email: "three@example.com", name: "Settings" });
    expect(usernameOf("one@example.com")).toBe("juergen-mueller");
    expect(usernameOf("two@example.com")).toBe("juergen-mueller2");
    expect(usernameOf("three@example.com")).toBe("settings2");
  });

  it("keeps the invite unused when the username is taken", async () => {
    const { app: created, admin } = await setup({ RISU_DEFAULTS_REGISTRATION: "invite" });
    current = created;
    setUsername(admin.id, "anna");
    const { link } = createInvite(test.ctx, { createdBy: admin.id });
    const token = new URL(link).searchParams.get("invite")!;
    const response = await signUp(current, { email: "new@example.com", username: "anna" }, token);
    expect(response.status).toBe(409);
    expect(findInviteByToken(test.ctx.db, token)?.usedAt).toBeNull();
    expect((await signUp(current, { email: "new@example.com", username: "anna2" }, token)).status).toBe(200);
  });
});

describe("the setup", () => {
  it("takes a username, or makes one from the display name", async () => {
    test?.cleanup();
    test = createTestContext();
    current = createApp(test.ctx);
    const response = await request(current, "/api/v1/setup", { body: { email: "jan@example.com", password: testPassword, displayName: "Jan N", username: "Jan" } });
    expect(response.status).toBe(201);
    expect((await jsonOf(response)).user).toMatchObject({ username: "jan", displayName: "Jan N" });

    test.cleanup();
    test = createTestContext();
    current = createApp(test.ctx);
    const generated = await request(current, "/api/v1/setup", { body: { email: "jan@example.com", password: testPassword, displayName: "Jan Naubert" } });
    expect((await jsonOf(generated)).user.username).toBe("jan-naubert");
  });

  it("refuses a reserved username", async () => {
    test?.cleanup();
    test = createTestContext();
    current = createApp(test.ctx);
    const response = await request(current, "/api/v1/setup", { body: { email: "jan@example.com", password: testPassword, username: "admin" } });
    expect(response.status).toBe(400);
    expect(usernameOf("jan@example.com")).toBeUndefined();
  });
});

describe("PATCH /api/v1/me/profile with a username", () => {
  it("changes it, in lower case; the old one no longer finds the profile", async () => {
    const { app: created, admin } = await setup();
    current = created;
    const before = usernameOf("admin@example.com")!;
    const response = await patchProfile(admin.cookie, { username: "Chef_Anna" });
    expect(response.status).toBe(200);
    expect((await jsonOf(response)).user.username).toBe("chef_anna");
    expect((await jsonOf(await request(current, "/api/v1/me", { cookie: admin.cookie }))).user.username).toBe("chef_anna");
    expect((await profileByUsername("chef_anna", admin.cookie)).status).toBe(200);
    expect((await profileByUsername(before, admin.cookie)).status).toBe(404);
  });

  it("answers 409 username_taken for someone else's username, in any case, and keeps the own one", async () => {
    const { app: created, admin } = await setup();
    current = created;
    const bob = await createTestUser(test.ctx);
    setUsername(bob.id, "bob");
    const taken = await patchProfile(admin.cookie, { username: "BOB" });
    expect(taken.status).toBe(409);
    expect((await jsonOf(taken)).error).toBe("username_taken");
    expect((await patchProfile(bob.cookie, { username: "bob", bio: "Hi" })).status).toBe(200);
  });

  it("answers 409 username_taken when someone takes the name between the check and the save", async () => {
    const { app: created, admin } = await setup();
    current = created;
    const bob = await createTestUser(test.ctx);
    setUsername(bob.id, "bob");
    const check = spyOn(usernames, "isUsernameTaken").mockReturnValue(false);
    try {
      const raced = await patchProfile(admin.cookie, { username: "bob" });
      expect(raced.status).toBe(409);
      expect((await jsonOf(raced)).error).toBe("username_taken");
    } finally {
      check.mockRestore();
    }
  });

  it("refuses invalid and reserved usernames", async () => {
    const { app: created, admin } = await setup();
    current = created;
    for (const username of ["ab", "a".repeat(31), "_x_", "anna weber", "api", "u"]) {
      const response = await patchProfile(admin.cookie, { username });
      expect(response.status, username).toBe(400);
      expect((await jsonOf(response)).error).toBe("validation_failed");
    }
  });

  it("needs a session", async () => {
    current = (await setup()).app;
    expect((await patchProfile("", { username: "someone" })).status).toBe(401);
  });
});

describe("GET /api/v1/users/username-available", () => {
  it("tells visitors whether a username is free, and why not", async () => {
    const { app: created, admin } = await setup();
    current = created;
    setUsername(admin.id, "anna");
    expect(await jsonOf(await available("Leo"))).toEqual({ username: "leo", available: true, reason: null });
    expect(await jsonOf(await available("ANNA"))).toEqual({ username: "anna", available: false, reason: "taken" });
    expect((await jsonOf(await available("admin"))).reason).toBe("reserved");
    expect((await jsonOf(await available("a!"))).reason).toBe("tooShort");
    expect((await jsonOf(await available("a b c"))).reason).toBe("invalid");
    expect((await jsonOf(await available("a".repeat(31)))).reason).toBe("tooLong");
  });

  it("counts the own username as available when signed in", async () => {
    const { app: created, admin } = await setup();
    current = created;
    setUsername(admin.id, "anna");
    expect((await jsonOf(await available("anna", admin.cookie))).available).toBe(true);
    const bob = await createTestUser(test.ctx);
    expect((await jsonOf(await available("anna", bob.cookie))).available).toBe(false);
  });

  it("is rate limited per address", async () => {
    current = (await setup({ RISU_AUTH_RATE_LIMIT_ENABLED: "true" })).app;
    for (let index = 0; index < rateLimits.usernameCheck.max; index++) {
      expect((await available("leo", undefined, "203.0.113.7")).status).toBe(200);
    }
    expect((await available("leo", undefined, "203.0.113.7")).status).toBe(429);
    expect((await available("leo", undefined, "203.0.113.8")).status).toBe(200);
  });
});

describe("GET /api/v1/users/by-username/:username/profile", () => {
  it("shows the same profile as the id route, in any case", async () => {
    const { app: created, admin } = await setup();
    current = created;
    setUsername(admin.id, "anna");
    const byId = (await jsonOf(await request(current, `/api/v1/users/${admin.id}/profile`, { cookie: admin.cookie }))) as UserProfile;
    const byName = (await jsonOf(await profileByUsername("Anna", admin.cookie))) as UserProfile;
    expect(byName).toEqual(byId);
    expect(byName).toMatchObject({ id: admin.id, username: "anna" });
  });

  it("is 404 for unknown and banned users and for the placeholder of deleted users", async () => {
    const { app: created, admin } = await setup();
    current = created;
    const banned = await createTestUser(test.ctx, { banned: true });
    ensureDeletedUser(test.ctx.db);
    expect((await profileByUsername("nobody-here", admin.cookie)).status).toBe(404);
    expect((await profileByUsername(usernameOf(banned.email)!, admin.cookie)).status).toBe(404);
    expect((await profileByUsername("deleted-user", admin.cookie)).status).toBe(404);
  });

  it("follows the public content setting for visitors like the id route", async () => {
    const { app: created, admin } = await setup();
    current = created;
    setUsername(admin.id, "anna");
    updateSettings(test.ctx, { publicContent: false });
    expect((await profileByUsername("anna")).status).toBe(401);
    updateSettings(test.ctx, { publicContent: true });
    expect((await profileByUsername("anna")).status).toBe(200);
  });
});

describe("usernames in public user info", () => {
  it("come with recipe owners and household members, and admins can search by them", async () => {
    const { app: created, admin } = await setup();
    current = created;
    setUsername(admin.id, "anna");
    const recipe = await request(current, "/api/v1/recipes", {
      cookie: admin.cookie,
      body: { title: "Soup", language: "en", visibility: "public", amountsTo: { amount: 2, unit: "servings" }, ingredientCategories: [] },
    });
    expect((await jsonOf(recipe)).owner).toMatchObject({ id: admin.id, username: "anna" });
    await request(current, "/api/v1/household", { cookie: admin.cookie, body: { name: "Home" } });
    const household = await jsonOf(await request(current, "/api/v1/household", { cookie: admin.cookie }));
    expect(household.household.members[0]).toMatchObject({ userId: admin.id, username: "anna" });
    test.ctx.db.update(userTable).set({ role: "admin" }).where(eq(userTable.id, admin.id)).run();
    const users = await jsonOf(await request(current, "/api/v1/admin/users?q=ann", { cookie: admin.cookie }));
    expect(users.items.map((user: { username: string }) => user.username)).toEqual(["anna"]);
  });
});
