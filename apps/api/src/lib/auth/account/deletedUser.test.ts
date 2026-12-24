import { deletedUsername } from "@risu/shared/username";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { createApp } from "../../../app";
import { createTestUser, jsonOf, request, testPassword } from "../../../test/authHelpers";
import { createTestContext } from "../../../test/createTestContext";
import { listUsers } from "../../admin/users";
import { needsSetup } from "../setup/setup";
import { deletedUserId, ensureDeletedUser, isReservedEmail } from "./deletedUser";

let test: ReturnType<typeof createTestContext>;

beforeEach(() => {
  test = createTestContext();
});

afterEach(() => {
  test.cleanup();
});

describe("the placeholder for deleted users", () => {
  it("is created on demand and only once", () => {
    expect(ensureDeletedUser(test.ctx.db)).toBe(deletedUserId);
    expect(ensureDeletedUser(test.ctx.db)).toBe(deletedUserId);
    expect(test.ctx.db.$client.query("SELECT count(*) AS n FROM user").get()).toEqual({ n: 1 });
  });

  it("does not count as a user: an empty instance still needs setup", () => {
    ensureDeletedUser(test.ctx.db);
    expect(needsSetup(test.ctx.db)).toBe(true);
  });

  it("stays out of the admin user list, counts and lookups", async () => {
    const admin = await createTestUser(test.ctx);
    ensureDeletedUser(test.ctx.db);
    const app = createApp(test.ctx);

    expect(listUsers(test.ctx, { page: 1, pageSize: 25 }).total).toBe(1);
    expect(listUsers(test.ctx, { q: "deleted", page: 1, pageSize: 25 }).items).toEqual([]);
    expect(await jsonOf(await request(app, "/api/v1/admin/overview", { cookie: admin.cookie }))).toMatchObject({ users: 1, admins: 1 });
    const actions = [["POST", "ban", {}], ["POST", "unban", {}], ["PUT", "role", { role: "admin" }], ["POST", "reset-link", {}]] as const;
    for (const [method, path, body] of actions) {
      const response = await request(app, `/api/v1/admin/users/${deletedUserId}/${path}`, { method, body, cookie: admin.cookie });
      expect(response.status).toBe(404);
    }
    expect((await request(app, `/api/v1/admin/users/${deletedUserId}`, { method: "DELETE", cookie: admin.cookie })).status).toBe(404);
  });

  it("cannot sign in or reset a password", async () => {
    await createTestUser(test.ctx);
    ensureDeletedUser(test.ctx.db);
    const app = createApp(test.ctx);
    const signIn = await request(app, "/api/auth/sign-in/email", { body: { email: "deleted-user@invalid", password: "anything at all" } });
    expect(signIn.status).toBeGreaterThanOrEqual(400);
    expect(signIn.headers.getSetCookie()).toEqual([]);
    expect(test.ctx.db.$client.query("SELECT count(*) AS n FROM session WHERE user_id = ?").get(deletedUserId)).toEqual({ n: 0 });
    expect(test.ctx.db.$client.query("SELECT count(*) AS n FROM account WHERE user_id = ?").get(deletedUserId)).toEqual({ n: 0 });
  });

  it("fails instead of returning a missing id when another account holds its email", () => {
    test.ctx.db.$client.run("INSERT INTO user (id, name, username, email, email_verified, created_at, updated_at) VALUES ('other', 'x', 'other', 'deleted-user@invalid', 0, 0, 0)");
    expect(() => ensureDeletedUser(test.ctx.db)).toThrow();
  });

  it("fails the same way when another account holds its username", () => {
    test.ctx.db.$client.run("INSERT INTO user (id, name, username, email, email_verified, created_at, updated_at) VALUES ('other', 'x', 'deleted-user', 'x@example.com', 0, 0, 0)");
    expect(() => ensureDeletedUser(test.ctx.db)).toThrow();
  });

  it("has the reserved username, which no one can sign up with", () => {
    ensureDeletedUser(test.ctx.db);
    expect(test.ctx.db.$client.query("SELECT username FROM user WHERE id = ?").get(deletedUserId)).toEqual({ username: deletedUsername });
  });
});

describe("the reserved email domain", () => {
  it("matches the invalid domain and its subdomains only", () => {
    expect(isReservedEmail("deleted-user@invalid")).toBe(true);
    expect(isReservedEmail(" Someone@Mail.INVALID ")).toBe(true);
    expect(isReservedEmail("someone@invalid.example.com")).toBe(false);
    expect(isReservedEmail("someone@example.com")).toBe(false);
  });

  it("is refused for a sign-up", async () => {
    test = createTestContext({ RISU_DEFAULTS_REGISTRATION: "open" });
    await createTestUser(test.ctx);
    const app = createApp(test.ctx);
    const response = await request(app, "/api/auth/sign-up/email", { body: { email: "someone@mail.invalid", password: testPassword, name: "Sneaky" } });
    expect(response.status).toBe(400);
    expect(await jsonOf(response)).toMatchObject({ code: "EMAIL_RESERVED" });
    expect(test.ctx.db.$client.query("SELECT count(*) AS n FROM user").get()).toEqual({ n: 1 });
  });

  it("is refused for an email change", async () => {
    const user = await createTestUser(test.ctx, { email: "me@example.com" });
    const app = createApp(test.ctx);
    const response = await request(app, "/api/auth/change-email", { body: { newEmail: "someone@mail.invalid", currentPassword: testPassword }, cookie: user.cookie });
    expect(response.status).toBe(400);
    expect(test.ctx.db.$client.query("SELECT email FROM user WHERE id = ?").get(user.id)).toEqual({ email: "me@example.com" });
  });
});
