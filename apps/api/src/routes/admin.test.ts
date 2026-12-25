import type { TestUser } from "../test/authHelpers";
import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";
import { eq } from "drizzle-orm";
import { createApp } from "../app";
import { user as userTable, verification } from "../db/schema";
import { banUser, changeRole, createResetLink } from "../lib/admin/users";
import { createApiKey } from "../lib/apiKeys/apiKeys";
import { passwordLockout, takePasswordAttempt } from "../lib/auth/password/passwordLockout";
import { createInvite } from "../lib/invites/invites";
import { appVersion } from "../lib/version";
import { cookieOf, createTestUser, jsonOf, request, requestWithKey, testOrigin, testPassword } from "../test/authHelpers";
import { createTestContext } from "../test/createTestContext";
import { secretOfUri, totpCode } from "../test/totp";

let test: ReturnType<typeof createTestContext>;
let app: ReturnType<typeof createApp>;
let admin: TestUser;

beforeEach(async () => {
  test = createTestContext();
  app = createApp(test.ctx);
  admin = await createTestUser(test.ctx, { email: "admin@example.com" });
});

afterEach(() => {
  test.cleanup();
});

const as = (cookie: string) => (path: string, method = "GET", body?: unknown) => request(app, path, { method, body, cookie });

// Every row has a body slot: bun reads a callback with more parameters than a row has values as a done callback
const adminEndpoints: [string, string, unknown][] = [
  ["GET", "/api/v1/admin/overview", undefined],
  ["GET", "/api/v1/admin/settings", undefined],
  ["PATCH", "/api/v1/admin/settings", { publicContent: true }],
  ["POST", "/api/v1/admin/settings/test-email", {}],
  ["GET", "/api/v1/admin/invites", undefined],
  ["POST", "/api/v1/admin/invites", {}],
  ["DELETE", "/api/v1/admin/invites/some-id", undefined],
  ["GET", "/api/v1/admin/users", undefined],
  ["GET", "/api/v1/admin/users/some-id", undefined],
  ["PUT", "/api/v1/admin/users/some-id/role", { role: "user" }],
  ["POST", "/api/v1/admin/users/some-id/ban", {}],
  ["POST", "/api/v1/admin/users/some-id/unban", {}],
  ["POST", "/api/v1/admin/users/some-id/reset-link", {}],
  ["POST", "/api/v1/admin/users/some-id/revoke-sessions", {}],
  ["POST", "/api/v1/admin/users/some-id/verify-email", {}],
  ["POST", "/api/v1/admin/users/some-id/turn-off-two-factor", {}],
  ["DELETE", "/api/v1/admin/users/some-id", undefined],
  ["GET", "/api/v1/admin/reports", undefined],
  ["GET", "/api/v1/admin/reports/some-id", undefined],
  ["POST", "/api/v1/admin/reports/some-id/dismiss", {}],
  ["POST", "/api/v1/admin/reports/some-id/resolve", {}],
  ["POST", "/api/v1/admin/reports/some-id/make-private", {}],
  ["POST", "/api/v1/admin/reports/some-id/suspend-owner", {}],
];

describe("who may use the admin routes", () => {
  it.each(adminEndpoints)("%s %s: 401 for visitors", async (method, path, body) => {
    expect((await request(app, path, { method, body })).status).toBe(401);
  });

  it.each(adminEndpoints)("%s %s: 403 for regular users", async (method, path, body) => {
    const user = await createTestUser(test.ctx);
    expect((await as(user.cookie)(path, method, body)).status).toBe(403);
  });

  it.each(adminEndpoints)("%s %s: 403 for banned admins", async (method, path, body) => {
    const banned = await createTestUser(test.ctx, { role: "admin", banned: true });
    expect((await as(banned.cookie)(path, method, body)).status).toBe(403);
  });
});

describe("Better Auth's own admin routes", () => {
  it.each([["set-role"], ["remove-user"], ["impersonate-user"], ["set-user-password"], ["list-users"]])("/api/auth/admin/%s answers 404 even for an admin", async (name) => {
    const user = await createTestUser(test.ctx);
    const response = await request(app, `/api/auth/admin/${name}`, { cookie: admin.cookie, body: { userId: user.id, role: "admin", newPassword: "x".repeat(12) } });
    expect(response.status).toBe(404);
    const row = test.ctx.db.$client.query("SELECT role FROM user WHERE id = ?").get(user.id) as { role: string } | null;
    expect(row?.role).toBe("user");
  });
});

describe("instance and settings", () => {
  it("seeds the settings from config and tells visitors the public subset", async () => {
    const response = await request(app, "/api/v1/instance");
    expect(response.status).toBe(200);
    expect(await jsonOf(response)).toEqual({
      instanceName: "Risu",
      defaultLanguage: "en",
      registration: "invite",
      publicContent: false,
      needsSetup: false,
      passwordLogin: true,
      emailEnabled: false,
      apiEnabled: true,
      mcpEnabled: true,
      webhooksEnabled: true,
      communitiesEnabled: true,
      publicUrl: testOrigin,
      oidcProviders: [],
      version: appVersion,
      build: appVersion, // no built web app in tests
    });
  });

  it("starts from the config defaults and lets the admin change them", async () => {
    test.cleanup();
    test = createTestContext({ RISU_DEFAULTS_INSTANCE_NAME: "Grandma's", RISU_DEFAULTS_REGISTRATION: "open", RISU_DEFAULTS_LANGUAGE: "de" });
    app = createApp(test.ctx);
    admin = await createTestUser(test.ctx);
    const get = await as(admin.cookie)("/api/v1/admin/settings");
    expect(await jsonOf(get)).toEqual({
      instanceName: "Grandma's",
      defaultLanguage: "de",
      registration: "open",
      publicContent: false,
      smtp: { enabled: false, host: "", from: "" },
    });

    const patch = await as(admin.cookie)("/api/v1/admin/settings", "PATCH", { registration: "closed", publicContent: true });
    expect(await jsonOf(patch)).toEqual({
      instanceName: "Grandma's",
      defaultLanguage: "de",
      registration: "closed",
      publicContent: true,
      smtp: { enabled: false, host: "", from: "" },
    });
    expect(await jsonOf(await request(app, "/api/v1/instance"))).toMatchObject({ registration: "closed", publicContent: true });
  });

  it("rejects bad settings", async () => {
    for (const body of [{}, { registration: "everyone" }, { instanceName: "" }, { unknown: 1 }, { publicContent: "yes" }]) {
      const response = await as(admin.cookie)("/api/v1/admin/settings", "PATCH", body);
      expect(response.status).toBe(400);
      expect((await jsonOf(response)).error).toBe("validation_failed");
    }
  });

  it("reports needsSetup on an empty instance", async () => {
    const empty = createTestContext();
    try {
      expect(await jsonOf(await request(createApp(empty.ctx), "/api/v1/instance"))).toMatchObject({ needsSetup: true });
    } finally {
      empty.cleanup();
    }
  });
});

describe("overview", () => {
  it("counts users, admins and open invites", async () => {
    await createTestUser(test.ctx);
    createInvite(test.ctx, { createdBy: admin.id });
    createInvite(test.ctx, { createdBy: admin.id }, new Date(Date.now() - 30 * 24 * 60 * 60 * 1000));
    const overview = await jsonOf(await as(admin.cookie)("/api/v1/admin/overview"));
    expect(overview).toMatchObject({ users: 2, admins: 1, openInvites: 1, openReports: 0, recipes: 0, storageBytes: 0 });
    expect(typeof overview.version).toBe("string");
  });
});

describe("invites", () => {
  it("creates an invite whose link is shown once and never again", async () => {
    const response = await as(admin.cookie)("/api/v1/admin/invites", "POST", { email: "Friend@Example.com", expiresInDays: 3 });
    expect(response.status).toBe(201);
    const created = await jsonOf(response);
    expect(created.link).toStartWith("https://recipes.example.com/register?invite=");
    expect(created).toMatchObject({ email: "friend@example.com", status: "open" });
    const days = (Date.parse(created.expiresAt) - Date.parse(created.createdAt)) / 86_400_000;
    expect(days).toBeCloseTo(3, 3);

    const token = new URL(created.link).searchParams.get("invite")!;
    const stored = JSON.stringify(test.ctx.db.$client.query("SELECT * FROM invites").all());
    expect(stored).not.toContain(token);

    const list = await jsonOf(await as(admin.cookie)("/api/v1/admin/invites"));
    expect(list.items).toHaveLength(1);
    expect(JSON.stringify(list)).not.toContain(token);
    expect(list.items[0].link).toBeUndefined();
  });

  it("expires after 7 days by default and validates the body", async () => {
    const created = await jsonOf(await as(admin.cookie)("/api/v1/admin/invites", "POST", {}));
    expect((Date.parse(created.expiresAt) - Date.parse(created.createdAt)) / 86_400_000).toBeCloseTo(7, 3);
    expect(created.email).toBeNull();
    for (const body of [{ email: "nope" }, { expiresInDays: 0 }, { role: "admin" }]) {
      expect((await as(admin.cookie)("/api/v1/admin/invites", "POST", body)).status).toBe(400);
    }
  });

  it("lists by status and revokes open invites only", async () => {
    const open = createInvite(test.ctx, { createdBy: admin.id });
    const expired = createInvite(test.ctx, { createdBy: admin.id }, new Date(Date.now() - 30 * 24 * 60 * 60 * 1000));
    const toRevoke = createInvite(test.ctx, { createdBy: admin.id });

    const revoked = await as(admin.cookie)(`/api/v1/admin/invites/${toRevoke.id}`, "DELETE");
    expect(revoked.status).toBe(200);
    expect((await jsonOf(revoked)).status).toBe("revoked");
    expect((await as(admin.cookie)(`/api/v1/admin/invites/${toRevoke.id}`, "DELETE")).status).toBe(409);
    expect((await as(admin.cookie)("/api/v1/admin/invites/missing", "DELETE")).status).toBe(404);

    const statusOf = async (status: string) => (await jsonOf(await as(admin.cookie)(`/api/v1/admin/invites?status=${status}`))).items.map((i: { id: string }) => i.id);
    expect(await statusOf("open")).toEqual([open.id]);
    expect(await statusOf("expired")).toEqual([expired.id]);
    expect(await statusOf("revoked")).toEqual([toRevoke.id]);
    expect(await statusOf("used")).toEqual([]);
    expect((await as(admin.cookie)("/api/v1/admin/invites?status=bogus")).status).toBe(400);
  });
});

describe("user list", () => {
  it("searches, pages and counts", async () => {
    await createTestUser(test.ctx, { email: "anna@example.com" });
    await createTestUser(test.ctx, { email: "bob@example.com" });
    await createTestUser(test.ctx, { email: "hundred_percent@example.com" });

    const all = await jsonOf(await as(admin.cookie)("/api/v1/admin/users"));
    expect(all).toMatchObject({ total: 4, page: 1, pageSize: 25 });
    expect(all.items[0]).toMatchObject({ role: expect.any(String), banned: false, recipeCount: 0 });
    expect(all.items[0].password).toBeUndefined();

    const search = await jsonOf(await as(admin.cookie)("/api/v1/admin/users?q=ANNA"));
    expect(search.items.map((u: { email: string }) => u.email)).toEqual(["anna@example.com"]);

    // "_" is a LIKE wildcard; it must match a literal underscore only
    const wildcard = await jsonOf(await as(admin.cookie)("/api/v1/admin/users?q=_"));
    expect(wildcard.items.map((u: { email: string }) => u.email)).toEqual(["hundred_percent@example.com"]);

    const first = await jsonOf(await as(admin.cookie)("/api/v1/admin/users?pageSize=3"));
    const second = await jsonOf(await as(admin.cookie)("/api/v1/admin/users?pageSize=3&page=2"));
    expect(first.items).toHaveLength(3);
    expect(second.items).toHaveLength(1);
    expect(new Set([...first.items, ...second.items].map((u: { id: string }) => u.id)).size).toBe(4);

    expect((await as(admin.cookie)("/api/v1/admin/users?pageSize=1000")).status).toBe(400);
    expect((await as(admin.cookie)("/api/v1/admin/users?page=0")).status).toBe(400);
  });
});

describe("user list filter", () => {
  const list = async (query: string) => jsonOf(await as(admin.cookie)(`/api/v1/admin/users${query}`));
  const emails = (body: { items: { email: string }[] }) => body.items.map((u) => u.email).sort();

  async function seed() {
    const anna = await createTestUser(test.ctx, { email: "anna@example.com" });
    const bob = await createTestUser(test.ctx, { email: "bob@example.com" });
    const cleo = await createTestUser(test.ctx, { email: "cleo@example.com" });
    const dan = await createTestUser(test.ctx, { email: "dan@example.com" });
    await changeRole(test.ctx, anna.id, "admin");
    await banUser(test.ctx, admin.id, bob.id, {});
    await banUser(test.ctx, admin.id, cleo.id, { expiresAt: new Date(Date.now() + 86_400_000) });
    // A temporary ban that ended: `banned` stays true until the next sign-in clears it
    test.ctx.db.update(userTable).set({ banned: true, banExpires: new Date(Date.now() - 1000) }).where(eq(userTable.id, dan.id)).run();
  }

  it("keeps the admins", async () => {
    await seed();
    const body = await list("?filter=admins");
    expect(emails(body)).toEqual(["admin@example.com", "anna@example.com"]);
    expect(body.total).toBe(2);
  });

  it("keeps the accounts suspended right now, permanent or temporary, not the ones whose ban ended", async () => {
    await seed();
    const body = await list("?filter=suspended");
    expect(emails(body)).toEqual(["bob@example.com", "cleo@example.com"]);
    expect(body.total).toBe(2);
    expect(body.items.every((u: { banned: boolean }) => u.banned)).toBe(true);
  });

  it("counts the three filters whichever one is chosen", async () => {
    await seed();
    const counts = { all: 5, admins: 2, suspended: 2 };
    expect((await list("")).counts).toEqual(counts);
    expect((await list("?filter=admins")).counts).toEqual(counts);
    expect((await list("?filter=suspended&pageSize=1")).counts).toEqual(counts);
    expect((await list("?filter=suspended&pageSize=1")).items).toHaveLength(1);
  });

  it("counts within the search, and combines the filter with it", async () => {
    await seed();
    const searched = await list("?q=an");
    expect(searched.counts).toEqual({ all: 2, admins: 1, suspended: 0 });
    expect(emails(searched)).toEqual(["anna@example.com", "dan@example.com"]);
    const combined = await list("?q=b&filter=suspended");
    expect(emails(combined)).toEqual(["bob@example.com"]);
    expect(combined.counts).toEqual({ all: 1, admins: 0, suspended: 1 });
    expect((await list("?q=anna&filter=suspended")).items).toEqual([]);
  });

  it("rejects an unknown filter", async () => {
    expect((await as(admin.cookie)("/api/v1/admin/users?filter=banned")).status).toBe(400);
  });
});

describe("one user", () => {
  it("answers with the shape of a list entry", async () => {
    const anna = await createTestUser(test.ctx, { email: "anna@example.com" });
    await banUser(test.ctx, admin.id, anna.id, { reason: "Spam" });
    const entry = await jsonOf(await as(admin.cookie)(`/api/v1/admin/users/${anna.id}`));
    const listed = (await jsonOf(await as(admin.cookie)("/api/v1/admin/users?q=anna"))).items[0];
    expect(entry).toEqual(listed);
    expect(entry).toMatchObject({ id: anna.id, email: "anna@example.com", banned: true, banReason: "Spam", recipeCount: 0 });
    expect(entry.password).toBeUndefined();
  });

  it("answers 404 for an unknown user", async () => {
    expect((await as(admin.cookie)("/api/v1/admin/users/missing")).status).toBe(404);
  });
});

describe("roles", () => {
  it("promotes and demotes", async () => {
    const user = await createTestUser(test.ctx);
    const promoted = await as(admin.cookie)(`/api/v1/admin/users/${user.id}/role`, "PUT", { role: "admin" });
    expect((await jsonOf(promoted)).role).toBe("admin");
    expect((await as(user.cookie)("/api/v1/admin/overview")).status).toBe(200);

    const demoted = await as(admin.cookie)(`/api/v1/admin/users/${user.id}/role`, "PUT", { role: "user" });
    expect((await jsonOf(demoted)).role).toBe("user");
    expect((await as(user.cookie)("/api/v1/admin/overview")).status).toBe(403);
  });

  it("does not let the last admin demote themselves", async () => {
    const response = await as(admin.cookie)(`/api/v1/admin/users/${admin.id}/role`, "PUT", { role: "user" });
    expect(response.status).toBe(409);
    expect((await as(admin.cookie)("/api/v1/admin/overview")).status).toBe(200);
  });

  it("lets an admin step down when another active admin remains, but not when the other is banned", async () => {
    const other = await createTestUser(test.ctx, { role: "admin", banned: true });
    expect((await as(admin.cookie)(`/api/v1/admin/users/${admin.id}/role`, "PUT", { role: "user" })).status).toBe(409);
    await as(admin.cookie)(`/api/v1/admin/users/${other.id}/unban`, "POST");
    expect((await as(admin.cookie)(`/api/v1/admin/users/${admin.id}/role`, "PUT", { role: "user" })).status).toBe(200);
  });

  it("rejects unknown roles and users", async () => {
    expect((await as(admin.cookie)(`/api/v1/admin/users/${admin.id}/role`, "PUT", { role: "owner" })).status).toBe(400);
    expect((await as(admin.cookie)("/api/v1/admin/users/missing/role", "PUT", { role: "user" })).status).toBe(404);
  });
});

describe("the invites an admin made", () => {
  const isValid = async (token: string) => (await jsonOf(await request(app, `/api/v1/invites/${token}`))).valid;

  it.each([
    ["is suspended", (id: string) => as(admin.cookie)(`/api/v1/admin/users/${id}/ban`, "POST", {})],
    ["loses the role", (id: string) => as(admin.cookie)(`/api/v1/admin/users/${id}/role`, "PUT", { role: "user" })],
  ])("stop working when they %s, those of others go on", async (_, change) => {
    const other = await createTestUser(test.ctx, { role: "admin" });
    const tokenOf = async (cookie: string) => new URL((await jsonOf(await as(cookie)("/api/v1/admin/invites", "POST", {}))).link).searchParams.get("invite")!;
    const [theirs, mine] = [await tokenOf(other.cookie), await tokenOf(admin.cookie)];
    expect(await isValid(theirs)).toBe(true);
    expect((await change(other.id)).status).toBe(200);
    expect(await isValid(theirs)).toBe(false);
    expect(await isValid(mine)).toBe(true);
    expect(test.logs.find((entry) => entry.message === "Open invites of a user revoked")?.fields).toMatchObject({ userId: other.id, count: 1 });
  });
});

describe("two admins acting on each other at once", () => {
  const activeAdmins = () => (test.ctx.db.$client.query("SELECT count(*) AS n FROM user WHERE role = 'admin' AND banned = 0").get() as { n: number }).n;

  // Straight through lib/admin: over HTTP the role guard of the second request usually runs after the first write
  const settled = async (changes: Promise<unknown>[]) => (await Promise.allSettled(changes)).map((result) => result.status);

  it("cannot both demote each other", async () => {
    const other = await createTestUser(test.ctx, { role: "admin" });
    const results = await settled([changeRole(test.ctx, other.id, "user"), changeRole(test.ctx, admin.id, "user")]);
    expect(results).toEqual(["fulfilled", "rejected"]);
    expect(activeAdmins()).toBe(1);
  });

  it("cannot both ban each other", async () => {
    const other = await createTestUser(test.ctx, { role: "admin" });
    const results = await settled([banUser(test.ctx, admin.id, other.id, {}), banUser(test.ctx, other.id, admin.id, {})]);
    expect(results).toEqual(["fulfilled", "rejected"]);
    expect(activeAdmins()).toBe(1);
  });

  it("cannot ban and delete each other", async () => {
    const other = await createTestUser(test.ctx, { role: "admin" });
    await Promise.all([as(admin.cookie)(`/api/v1/admin/users/${other.id}`, "DELETE"), as(other.cookie)(`/api/v1/admin/users/${admin.id}/ban`, "POST", {})]);
    expect(activeAdmins()).toBe(1);
  });
});

describe("ban", () => {
  it("bans with a reason, ends their sessions, blocks sign-in, and unbans", async () => {
    const user = await createTestUser(test.ctx, { email: "target@example.com" });
    const ban = await as(admin.cookie)(`/api/v1/admin/users/${user.id}/ban`, "POST", { reason: "spam" });
    expect(ban.status).toBe(200);
    expect(await jsonOf(ban)).toMatchObject({ banned: true, banReason: "spam", banExpires: null });
    expect((await as(user.cookie)("/api/v1/me")).status).toBe(401);
    expect((await request(app, "/api/auth/sign-in/email", { body: { email: "target@example.com", password: testPassword } })).status).toBe(403);

    const unban = await as(admin.cookie)(`/api/v1/admin/users/${user.id}/unban`, "POST");
    expect((await jsonOf(unban)).banned).toBe(false);
    const signIn = await request(app, "/api/auth/sign-in/email", { body: { email: "target@example.com", password: testPassword } });
    expect(signIn.status).toBe(200);
  });

  it("tells the banned person the reason and end date after the right password, and nothing after a wrong one", async () => {
    const user = await createTestUser(test.ctx, { email: "target@example.com" });
    const expiresAt = new Date(Date.now() + 3_600_000).toISOString();
    await as(admin.cookie)(`/api/v1/admin/users/${user.id}/ban`, "POST", { reason: "spam", expiresAt });
    const signIn = (password: string) => request(app, "/api/auth/sign-in/email", { body: { email: "Target@example.com", password } });

    const right = await signIn(testPassword);
    expect(right.status).toBe(403);
    const body = await jsonOf(right);
    expect(body).toMatchObject({ code: "BANNED_USER", banReason: "spam" });
    expect(Math.abs(Date.parse(body.banExpires) - Date.parse(expiresAt))).toBeLessThan(2000);

    const wrong = await signIn("not the password");
    expect(wrong.status).toBe(401);
    expect(JSON.stringify(await jsonOf(wrong))).not.toContain("spam");
  });

  it("says no reason and no end date when the admin gave none", async () => {
    const user = await createTestUser(test.ctx, { email: "target@example.com" });
    const ban = await as(admin.cookie)(`/api/v1/admin/users/${user.id}/ban`, "POST", {});
    expect(await jsonOf(ban)).toMatchObject({ banReason: null, banExpires: null });
    const right = await request(app, "/api/auth/sign-in/email", { body: { email: "target@example.com", password: testPassword } });
    expect(await jsonOf(right)).toMatchObject({ code: "BANNED_USER", banReason: null, banExpires: null });
  });

  it("takes an expiry", async () => {
    const user = await createTestUser(test.ctx);
    const expiresAt = new Date(Date.now() + 3_600_000).toISOString();
    const ban = await jsonOf(await as(admin.cookie)(`/api/v1/admin/users/${user.id}/ban`, "POST", { expiresAt }));
    expect(Math.abs(Date.parse(ban.banExpires) - Date.parse(expiresAt))).toBeLessThan(2000);
    expect((await as(admin.cookie)(`/api/v1/admin/users/${user.id}/ban`, "POST", { expiresAt: new Date(Date.now() - 1000).toISOString() })).status).toBe(400);
    expect((await as(admin.cookie)(`/api/v1/admin/users/${user.id}/ban`, "POST", { expiresAt: "tomorrow" })).status).toBe(400);
  });

  it("does not let admins ban themselves", async () => {
    const response = await as(admin.cookie)(`/api/v1/admin/users/${admin.id}/ban`, "POST", {});
    expect(response.status).toBe(403);
    expect((await jsonOf(response)).error).toBe("own_account");
    expect((await as(admin.cookie)("/api/v1/me")).status).toBe(200);
  });

  it("answers 404 for unknown users", async () => {
    expect((await as(admin.cookie)("/api/v1/admin/users/missing/ban", "POST", {})).status).toBe(404);
    expect((await as(admin.cookie)("/api/v1/admin/users/missing/unban", "POST")).status).toBe(404);
  });
});

describe("delete", () => {
  it("deletes a user with their sessions and logins", async () => {
    const user = await createTestUser(test.ctx);
    const response = await as(admin.cookie)(`/api/v1/admin/users/${user.id}`, "DELETE");
    expect(response.status).toBe(204);
    expect(test.ctx.db.$client.query("SELECT count(*) AS n FROM user WHERE id = ?").get(user.id)).toEqual({ n: 0 });
    expect(test.ctx.db.$client.query("SELECT count(*) AS n FROM account WHERE user_id = ?").get(user.id)).toEqual({ n: 0 });
    expect(test.ctx.db.$client.query("SELECT count(*) AS n FROM session WHERE user_id = ?").get(user.id)).toEqual({ n: 0 });
    expect((await as(user.cookie)("/api/v1/me")).status).toBe(401);
  });

  it("does not delete yourself or the last admin", async () => {
    const own = await as(admin.cookie)(`/api/v1/admin/users/${admin.id}`, "DELETE");
    expect(own.status).toBe(403);
    expect((await jsonOf(own)).error).toBe("own_account");
    expect((await as(admin.cookie)("/api/v1/admin/users/missing", "DELETE")).status).toBe(404);
  });

  it("deletes a banned admin; the acting admin is always an active one, so one is left", async () => {
    const banned = await createTestUser(test.ctx, { role: "admin", banned: true });
    expect((await as(admin.cookie)(`/api/v1/admin/users/${banned.id}`, "DELETE")).status).toBe(204);
    expect(test.ctx.db.$client.query("SELECT count(*) AS n FROM user WHERE role = 'admin'").get()).toEqual({ n: 1 });
  });
});

describe("reset links and sessions", () => {
  it("makes a reset link the user can use to set a new password", async () => {
    const user = await createTestUser(test.ctx, { email: "forgot@example.com" });
    const response = await as(admin.cookie)(`/api/v1/admin/users/${user.id}/reset-link`, "POST");
    expect(response.status).toBe(201);
    const { link, expiresAt } = await jsonOf(response);
    expect(link).toStartWith("https://recipes.example.com/reset-password/");
    expect(Date.parse(expiresAt)).toBeGreaterThan(Date.now());

    const key = createApiKey(test.ctx.db, user.id, { name: "Script", scopes: ["recipes:read"] });
    const token = link.split("/").pop()!;
    // Not in the database, so not in its backups either
    expect(JSON.stringify(test.ctx.db.select().from(verification).all())).not.toContain(token);
    const reset = await request(app, "/api/auth/reset-password", { body: { token, newPassword: "a brand new password" } });
    expect(reset.status).toBe(200);
    // A reset is about the password; API keys keep working
    expect((await requestWithKey(app, key.secret, "/api/v1/recipes")).status).toBe(200);
    // Old sessions are gone, the old password no longer works, the new one does
    expect((await as(user.cookie)("/api/v1/me")).status).toBe(401);
    expect((await request(app, "/api/auth/sign-in/email", { body: { email: "forgot@example.com", password: testPassword } })).status).toBe(401);
    const signIn = await request(app, "/api/auth/sign-in/email", { body: { email: "forgot@example.com", password: "a brand new password" } });
    expect(signIn.status).toBe(200);
    expect((await as(cookieOf(signIn))("/api/v1/me")).status).toBe(200);

    // A reset link works once
    expect((await request(app, "/api/auth/reset-password", { body: { token, newPassword: "another new password" } })).status).toBe(400);
  });

  it("lifts the password lockout, so the new password works right away", async () => {
    await createTestUser(test.ctx, { email: "locked@example.com" });
    const user = test.ctx.db.$client.query("SELECT id FROM user WHERE email = 'locked@example.com'").get() as { id: string };
    for (let i = 0; i < passwordLockout.maxFailures; i++) {
      takePasswordAttempt(test.ctx.db, "locked@example.com");
    }
    const { link } = await jsonOf(await as(admin.cookie)(`/api/v1/admin/users/${user.id}/reset-link`, "POST"));
    const token = link.split("/").pop()!;
    expect((await request(app, "/api/auth/reset-password", { body: { token, newPassword: "a brand new password" } })).status).toBe(200);
    expect((await request(app, "/api/auth/sign-in/email", { body: { email: "locked@example.com", password: "a brand new password" } })).status).toBe(200);
  });

  it("close the live streams of the sessions they end", async () => {
    const user = await createTestUser(test.ctx, { email: "streams@example.com" });
    const sessionId = (test.ctx.db.$client.query("SELECT id FROM session WHERE user_id = ? ORDER BY created_at DESC").get(user.id) as { id: string }).id;
    const closed = spyOn(test.ctx.live.hub, "closeSession");
    const { link } = await jsonOf(await as(admin.cookie)(`/api/v1/admin/users/${user.id}/reset-link`, "POST"));
    expect((await request(app, "/api/auth/reset-password", { body: { token: link.split("/").pop()!, newPassword: "a brand new password" } })).status).toBe(200);
    expect(closed.mock.calls.map(([id]) => id)).toContain(sessionId);
  });

  it("stop working when they expire, and leave the password alone", async () => {
    const user = await createTestUser(test.ctx, { email: "late@example.com" });
    const { link } = await jsonOf(await as(admin.cookie)(`/api/v1/admin/users/${user.id}/reset-link`, "POST"));
    test.ctx.db.$client.run("UPDATE verification SET expires_at = ?", [Date.now() - 1000]);
    const token = link.split("/").pop()!;
    expect((await request(app, "/api/auth/reset-password", { body: { token, newPassword: "a brand new password" } })).status).toBe(400);
    expect((await request(app, "/api/auth/sign-in/email", { body: { email: "late@example.com", password: testPassword } })).status).toBe(200);
  });

  it("shows the link without email, valid for an hour, and lets an account without a password set one with it", async () => {
    test.ctx.db.$client.run("INSERT INTO user (id, name, username, email) VALUES ('sso-only', 'S', 'sso-only', 'sso@example.com')");
    const response = await as(admin.cookie)("/api/v1/admin/users/sso-only/reset-link", "POST");
    expect(response.status).toBe(201);
    const { link, expiresAt } = await jsonOf(response);
    expect(Math.abs(Date.parse(expiresAt) - Date.now() - 60 * 60 * 1000)).toBeLessThan(60_000);
    const token = link.split("/").pop()!;
    expect((await request(app, "/api/auth/reset-password", { body: { token, newPassword: "a brand new password" } })).status).toBe(200);
    expect((await request(app, "/api/auth/sign-in/email", { body: { email: "sso@example.com", password: "a brand new password" } })).status).toBe(200);
  });

  it("does not hand out reset links to anyone through the public endpoint", async () => {
    const user = await createTestUser(test.ctx, { email: "forgot@example.com" });
    const response = await request(app, "/api/auth/request-password-reset", { body: { email: "forgot@example.com" } });
    expect(response.status).toBe(200);
    expect(JSON.stringify(await jsonOf(response))).not.toContain("reset-password/");
    expect(user.id).toBeTruthy();
  });

  it("answers 404 for unknown users", async () => {
    expect((await as(admin.cookie)("/api/v1/admin/users/missing/reset-link", "POST")).status).toBe(404);
  });

  it("answers 409 when password login is off", async () => {
    const off = createTestContext({ RISU_AUTH_PASSWORD_LOGIN: "false" });
    try {
      off.ctx.db.$client.run("INSERT INTO user (id, name, username, email) VALUES ('u1', 'U', 'u1', 'u@example.com')");
      await expect(createResetLink(off.ctx, "u1")).rejects.toMatchObject({ status: 409 });
    } finally {
      off.cleanup();
    }
  });

  it("marks a user's email as verified", async () => {
    const user = await createTestUser(test.ctx, { email: "unverified@example.com" });
    const listed = (await jsonOf(await as(admin.cookie)("/api/v1/admin/users?q=unverified"))).items[0];
    expect(listed.emailVerified).toBe(false);
    const response = await as(admin.cookie)(`/api/v1/admin/users/${user.id}/verify-email`, "POST");
    expect(response.status).toBe(200);
    expect((await jsonOf(response)).emailVerified).toBe(true);
    expect((await as(admin.cookie)("/api/v1/admin/users/missing/verify-email", "POST")).status).toBe(404);
  });

  describe("turning off two-factor authentication", () => {
    async function userWithTwoFactor() {
      const user = await createTestUser(test.ctx, { email: "lost@example.com" });
      const enabled = await request(app, "/api/auth/two-factor/enable", { body: { password: testPassword }, cookie: user.cookie });
      const secret = secretOfUri((await jsonOf(enabled)).totpURI);
      const verified = await request(app, "/api/auth/two-factor/verify-totp", { body: { code: totpCode(secret) }, cookie: cookieOf(enabled) || user.cookie });
      expect(verified.status).toBe(200);
      return user;
    }
    const listed = async (email: string) => (await jsonOf(await as(admin.cookie)(`/api/v1/admin/users?q=${email}`))).items[0];
    const signIn = async (email: string) => jsonOf(await request(app, "/api/auth/sign-in/email", { body: { email, password: testPassword } }));

    it("shows who has it on, and lets the person in with the password alone after an admin turns it off, which is logged", async () => {
      const user = await userWithTwoFactor();
      expect((await listed("lost@example.com")).twoFactorEnabled).toBe(true);
      expect((await listed("admin@example.com")).twoFactorEnabled).toBe(false);
      expect((await signIn("lost@example.com")).twoFactorRedirect).toBe(true);

      const response = await as(admin.cookie)(`/api/v1/admin/users/${user.id}/turn-off-two-factor`, "POST");
      expect(response.status).toBe(200);
      expect((await jsonOf(response)).twoFactorEnabled).toBe(false);
      expect((await listed("lost@example.com")).twoFactorEnabled).toBe(false);
      expect((await signIn("lost@example.com")).twoFactorRedirect).toBeUndefined();
      expect(test.logs.filter((entry) => entry.message === "Two-factor authentication turned off by an admin").map((entry) => entry.fields)).toEqual([
        expect.objectContaining({ userId: user.id, actorId: admin.id }),
      ]);
    });

    it("does nothing, and logs nothing, for an account without it", async () => {
      const user = await createTestUser(test.ctx, { email: "plain@example.com" });
      const response = await as(admin.cookie)(`/api/v1/admin/users/${user.id}/turn-off-two-factor`, "POST");
      expect(response.status).toBe(200);
      expect(test.logs.some((entry) => entry.message.includes("turned off by an admin"))).toBe(false);
    });

    it("refuses the own account, unknown users and people who are not admins", async () => {
      const user = await userWithTwoFactor();
      const own = await as(admin.cookie)(`/api/v1/admin/users/${admin.id}/turn-off-two-factor`, "POST");
      expect(own.status).toBe(403);
      expect((await jsonOf(own)).error).toBe("own_account");
      expect((await as(admin.cookie)("/api/v1/admin/users/missing/turn-off-two-factor", "POST")).status).toBe(404);
      const other = await createTestUser(test.ctx, { email: "other@example.com" });
      expect((await as(other.cookie)(`/api/v1/admin/users/${user.id}/turn-off-two-factor`, "POST")).status).toBe(403);
      expect((await listed("lost@example.com")).twoFactorEnabled).toBe(true);
    });
  });

  it("logs a user out everywhere, API keys included", async () => {
    const user = await createTestUser(test.ctx, { email: "multi@example.com" });
    const key = createApiKey(test.ctx.db, user.id, { name: "Script", scopes: ["recipes:read"] });
    const second = await request(app, "/api/auth/sign-in/email", { body: { email: "multi@example.com", password: testPassword } });
    expect((await as(cookieOf(second))("/api/v1/me")).status).toBe(200);

    const response = await as(admin.cookie)(`/api/v1/admin/users/${user.id}/revoke-sessions`, "POST");
    expect(response.status).toBe(204);
    expect((await as(user.cookie)("/api/v1/me")).status).toBe(401);
    expect((await as(cookieOf(second))("/api/v1/me")).status).toBe(401);
    expect((await as(admin.cookie)("/api/v1/me")).status).toBe(200);
    expect((await requestWithKey(app, key.secret, "/api/v1/recipes")).status).toBe(401);
    expect((await as(admin.cookie)("/api/v1/admin/users/missing/revoke-sessions", "POST")).status).toBe(404);
  });
});
