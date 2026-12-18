import type { MockOidc } from "../test/mockOidc";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { createApp } from "../app";
import { createApiKey } from "../lib/apiKeys/apiKeys";
import { passwordLockout } from "../lib/auth/passwordLockout";
import { rateLimits } from "../lib/auth/rateLimits";
import { cookieOf, createTestUser, jsonOf, request, testPassword } from "../test/authHelpers";
import { createTestContext } from "../test/createTestContext";
import { startMockOidc } from "../test/mockOidc";

// What the security page uses: Better Auth's own routes under /api/auth, exercised here as the web calls them

let test: ReturnType<typeof createTestContext>;
let app: ReturnType<typeof createApp>;

beforeEach(() => {
  test = createTestContext({ RISU_DEFAULTS_REGISTRATION: "open" });
  app = createApp(test.ctx);
});

afterEach(() => {
  test.cleanup();
});

function api(path: string, options: { body?: unknown; cookie?: string; method?: string } = {}) {
  return request(app, `/api/auth${path}`, options);
}

async function signInAgain(email: string) {
  return cookieOf(await api("/sign-in/email", { body: { email, password: testPassword } }));
}

describe("active sessions", () => {
  it("lists the user's own sessions only", async () => {
    const ada = await createTestUser(test.ctx, { email: "ada@example.com" });
    await createTestUser(test.ctx, { email: "bob@example.com" });
    await signInAgain("ada@example.com");

    const response = await api("/list-sessions", { cookie: ada.cookie });
    expect(response.status).toBe(200);
    const sessions = await jsonOf(response);
    const stored = test.ctx.db.$client.query("SELECT count(*) AS n FROM session WHERE user_id = ?").get(ada.id) as { n: number };
    expect(stored.n).toBeGreaterThanOrEqual(2);
    expect(sessions).toHaveLength(stored.n);
    expect(sessions.every((session: { userId: string }) => session.userId === ada.id)).toBe(true);
    expect((await api("/list-sessions")).status).toBe(401);
  });

  it("revokes one session by its token and leaves the others", async () => {
    const ada = await createTestUser(test.ctx, { email: "ada@example.com" });
    const other = await signInAgain("ada@example.com");
    const sessions = await jsonOf(await api("/list-sessions", { cookie: ada.cookie }));
    const otherToken = (await jsonOf(await request(app, "/api/auth/get-session", { cookie: other }))).session.token;
    expect(sessions.map((session: { token: string }) => session.token)).toContain(otherToken);

    const revoked = await api("/revoke-session", { body: { token: otherToken }, cookie: ada.cookie });
    expect(revoked.status).toBe(200);
    expect((await request(app, "/api/v1/me", { cookie: other })).status).toBe(401);
    expect((await request(app, "/api/v1/me", { cookie: ada.cookie })).status).toBe(200);
  });

  it("does not let one user revoke another user's session", async () => {
    const ada = await createTestUser(test.ctx, { email: "ada@example.com" });
    const bob = await createTestUser(test.ctx, { email: "bob@example.com" });
    const adaToken = (await jsonOf(await request(app, "/api/auth/get-session", { cookie: ada.cookie }))).session.token;

    await api("/revoke-session", { body: { token: adaToken }, cookie: bob.cookie });
    expect((await request(app, "/api/v1/me", { cookie: ada.cookie })).status).toBe(200);
  });

  it("revokes every other session and every API key in one go", async () => {
    const ada = await createTestUser(test.ctx, { email: "ada@example.com" });
    const bob = await createTestUser(test.ctx, { email: "bob@example.com" });
    const adaKey = createApiKey(test.ctx.db, ada.id, { name: "Script", scopes: ["recipes:read"] });
    const bobKey = createApiKey(test.ctx.db, bob.id, { name: "Script", scopes: ["recipes:read"] });
    const other = await signInAgain("ada@example.com");
    expect((await api("/revoke-other-sessions", { body: {}, cookie: ada.cookie })).status).toBe(200);
    expect((await request(app, "/api/v1/me", { cookie: other })).status).toBe(401);
    expect((await request(app, "/api/v1/me", { cookie: ada.cookie })).status).toBe(200);
    expect((await request(app, "/api/v1/recipes", { headers: { authorization: `Bearer ${adaKey.secret}` } })).status).toBe(401);
    expect((await request(app, "/api/v1/recipes", { headers: { authorization: `Bearer ${bobKey.secret}` } })).status).toBe(200);
  });

  it("keeps the API keys when a sign-out of other sessions fails", async () => {
    const ada = await createTestUser(test.ctx, { email: "ada@example.com" });
    const adaKey = createApiKey(test.ctx.db, ada.id, { name: "Script", scopes: ["recipes:read"] });
    expect((await api("/revoke-other-sessions", { body: {} })).status).toBe(401);
    expect((await request(app, "/api/v1/recipes", { headers: { authorization: `Bearer ${adaKey.secret}` } })).status).toBe(200);
  });
});

describe("changing the password", () => {
  it("needs the current password and a long enough new one", async () => {
    const ada = await createTestUser(test.ctx, { email: "ada@example.com" });
    const change = (body: unknown) => api("/change-password", { body, cookie: ada.cookie });
    expect((await change({ currentPassword: "not the password", newPassword: "a brand new password" })).status).toBe(400);
    expect((await change({ currentPassword: testPassword, newPassword: "short" })).status).toBe(400);
    expect((await api("/change-password", { body: { currentPassword: testPassword, newPassword: "a brand new password" } })).status).toBe(401);
    expect((await api("/sign-in/email", { body: { email: "ada@example.com", password: testPassword } })).status).toBe(200);
  });

  it("switches to the new password and can sign out the other devices, keeping the API keys", async () => {
    const ada = await createTestUser(test.ctx, { email: "ada@example.com" });
    const adaKey = createApiKey(test.ctx.db, ada.id, { name: "Script", scopes: ["recipes:read"] });
    const other = await signInAgain("ada@example.com");
    const changed = await api("/change-password", { body: { currentPassword: testPassword, newPassword: "a brand new password", revokeOtherSessions: true }, cookie: ada.cookie });
    expect(changed.status).toBe(200);
    expect((await request(app, "/api/v1/me", { cookie: other })).status).toBe(401);
    expect((await request(app, "/api/v1/me", { cookie: cookieOf(changed) || ada.cookie })).status).toBe(200);
    expect((await api("/sign-in/email", { body: { email: "ada@example.com", password: testPassword } })).status).toBe(401);
    expect((await api("/sign-in/email", { body: { email: "ada@example.com", password: "a brand new password" } })).status).toBe(200);
    expect((await request(app, "/api/v1/recipes", { headers: { authorization: `Bearer ${adaKey.secret}` } })).status).toBe(200);
  });
});

describe("too many wrong passwords", () => {
  const { maxFailures } = passwordLockout;
  const signIn = (email: string, password: string, peerIp = "203.0.113.9") => request(app, "/api/auth/sign-in/email", { body: { email, password }, peerIp });

  it("lock the password sign-in of the account, even with the right password and from other addresses", async () => {
    await createTestUser(test.ctx, { email: "ada@example.com" });
    for (let index = 0; index < maxFailures; index++) {
      expect((await signIn("ada@example.com", "wrong guess", `198.51.100.${index}`)).status).toBe(401);
    }
    const locked = await signIn("ADA@example.com", testPassword);
    expect(locked.status).toBe(429);
    expect((await jsonOf(locked)).code).toBe("PASSWORD_LOCKED");
    expect((await signIn("bob@example.com", "wrong guess")).status).toBe(401);
  });

  it("answer an address without an account the same way, so the lock tells nothing", async () => {
    for (let index = 0; index < maxFailures; index++) {
      expect((await signIn("nobody@example.com", "wrong guess")).status).toBe(401);
    }
    const locked = await signIn("nobody@example.com", "wrong guess");
    expect(locked.status).toBe(429);
    expect((await jsonOf(locked)).code).toBe("PASSWORD_LOCKED");
  });

  it("are forgotten after the right password", async () => {
    await createTestUser(test.ctx, { email: "ada@example.com" });
    for (let index = 0; index < maxFailures - 1; index++) {
      await signIn("ada@example.com", "wrong guess");
    }
    expect((await signIn("ada@example.com", testPassword)).status).toBe(200);
    expect((await signIn("ada@example.com", "wrong guess")).status).toBe(401);
    expect((await signIn("ada@example.com", testPassword)).status).toBe(200);
  });

  it("on the change-password form lock it too, also for the sign-in", async () => {
    const ada = await createTestUser(test.ctx, { email: "ada@example.com" });
    const change = (currentPassword: string) => api("/change-password", { body: { currentPassword, newPassword: "a brand new password" }, cookie: ada.cookie });
    for (let index = 0; index < maxFailures; index++) {
      expect((await change("wrong guess")).status).toBe(400);
    }
    const locked = await change(testPassword);
    expect(locked.status).toBe(429);
    expect((await jsonOf(locked)).code).toBe("PASSWORD_LOCKED");
    expect((await signIn("ada@example.com", testPassword)).status).toBe(429);
  });
});

describe("changing the email", () => {
  it("changes it right away for an account whose email nobody verified (no SMTP to confirm with)", async () => {
    const ada = await createTestUser(test.ctx, { email: "ada@example.com" });
    const changed = await api("/change-email", { body: { newEmail: "Ada.New@Example.com", currentPassword: testPassword }, cookie: ada.cookie });
    expect(changed.status).toBe(200);
    const me = await jsonOf(await request(app, "/api/v1/me", { cookie: cookieOf(changed) || ada.cookie }));
    expect(me.user.email).toBe("ada.new@example.com");
    expect((await api("/sign-in/email", { body: { email: "ada.new@example.com", password: testPassword } })).status).toBe(200);
  });

  it("refuses the same address, a visitor, and leaves another user's address alone", async () => {
    const ada = await createTestUser(test.ctx, { email: "ada@example.com" });
    await createTestUser(test.ctx, { email: "bob@example.com" });
    expect((await api("/change-email", { body: { newEmail: "ada@example.com", currentPassword: testPassword }, cookie: ada.cookie })).status).toBe(400);
    expect((await api("/change-email", { body: { newEmail: "new@example.com" } })).status).toBe(401);
    await api("/change-email", { body: { newEmail: "bob@example.com", currentPassword: testPassword }, cookie: ada.cookie });
    expect((await jsonOf(await request(app, "/api/v1/me", { cookie: ada.cookie }))).user.email).toBe("ada@example.com");
  });

  it("is refused for a verified email, which needs a confirmation mail first", async () => {
    const ada = await createTestUser(test.ctx, { email: "ada@example.com" });
    test.ctx.db.$client.query("UPDATE user SET email_verified = 1 WHERE id = ?").run(ada.id);
    expect((await api("/change-email", { body: { newEmail: "new@example.com", currentPassword: testPassword }, cookie: ada.cookie })).status).toBe(400);
    expect((await jsonOf(await request(app, "/api/v1/me", { cookie: ada.cookie }))).user.email).toBe("ada@example.com");
  });
});

describe("changing the email needs a fresh proof of identity", () => {
  it("refuses a password account without the current password or with a wrong one", async () => {
    const ada = await createTestUser(test.ctx, { email: "ada@example.com" });
    const missing = await api("/change-email", { body: { newEmail: "new@example.com" }, cookie: ada.cookie });
    expect(missing.status).toBe(403);
    expect((await jsonOf(missing)).code).toBe("WRONG_PASSWORD");
    const wrong = await api("/change-email", { body: { newEmail: "new@example.com", currentPassword: "not the password" }, cookie: ada.cookie });
    expect(wrong.status).toBe(403);
    expect((await jsonOf(wrong)).message).toBe("Enter your current password");
    expect((await jsonOf(await request(app, "/api/v1/me", { cookie: ada.cookie }))).user.email).toBe("ada@example.com");
  });

  it("changes the email with the right password", async () => {
    const ada = await createTestUser(test.ctx, { email: "ada@example.com" });
    const changed = await api("/change-email", { body: { newEmail: "new@example.com", currentPassword: testPassword }, cookie: ada.cookie });
    expect(changed.status).toBe(200);
    expect((await jsonOf(await request(app, "/api/v1/me", { cookie: cookieOf(changed) || ada.cookie }))).user.email).toBe("new@example.com");
  });

  it("limits the tries per client address", () => {
    expect(rateLimits.changeEmail).toEqual({ window: 900, max: 5 });
  });
});

describe("linked accounts", () => {
  let mock: MockOidc;

  beforeAll(() => {
    mock = startMockOidc();
  });

  afterAll(() => {
    mock.stop();
  });

  async function oidcUser() {
    test.cleanup();
    test = createTestContext({
      RISU_DEFAULTS_REGISTRATION: "open",
      RISU_AUTH_OIDC_0_ID: "mock",
      RISU_AUTH_OIDC_0_NAME: "Mock SSO",
      RISU_AUTH_OIDC_0_DISCOVERY_URL: mock.discoveryUrl,
      RISU_AUTH_OIDC_0_CLIENT_ID: "client",
      RISU_AUTH_OIDC_0_CLIENT_SECRET: "secret",
    });
    app = createApp(test.ctx);
    await createTestUser(test.ctx, { email: "admin@example.com" });
    const start = await api("/sign-in/social", { body: { provider: "mock", callbackURL: "/home" } });
    const state = new URL((await jsonOf(start)).url).searchParams.get("state")!;
    const code = mock.issueCode({ sub: "sso-1", email: "sso@example.com", name: "Sso" });
    const callback = await request(app, `/api/auth/callback/mock?code=${code}&state=${state}`, { cookie: cookieOf(start) });
    return cookieOf(callback);
  }

  it("lists the login methods without secrets, password accounts included", async () => {
    const ada = await createTestUser(test.ctx, { email: "ada@example.com" });
    const response = await api("/list-accounts", { cookie: ada.cookie });
    expect(response.status).toBe(200);
    const accounts = await jsonOf(response);
    expect(accounts.map((account: { providerId: string }) => account.providerId)).toEqual(["credential"]);
    expect(JSON.stringify(accounts)).not.toMatch(/password|accessToken|refreshToken|idToken/i);
    expect((await api("/list-accounts")).status).toBe(401);
  });

  it("shows an OIDC login, which has no password to change", async () => {
    const cookie = await oidcUser();
    const accounts = await jsonOf(await api("/list-accounts", { cookie }));
    expect(accounts.map((account: { providerId: string }) => account.providerId)).toEqual(["mock"]);
    expect(JSON.stringify(accounts)).not.toMatch(/accessToken|refreshToken|idToken/i);

    const change = await api("/change-password", { body: { currentPassword: "whatever", newPassword: "a brand new password" }, cookie });
    expect(change.status).toBe(400);
  });

  it("asks an account without a password for a session from the last 10 minutes", async () => {
    const cookie = await oidcUser();
    const fresh = await api("/change-email", { body: { newEmail: "new@example.com" }, cookie });
    expect(fresh.status).not.toBe(403);

    test.ctx.db.$client.query("UPDATE session SET created_at = ?").run(Date.now() - 11 * 60 * 1000);
    const stale = await api("/change-email", { body: { newEmail: "new@example.com" }, cookie });
    expect(stale.status).toBe(403);
    expect((await jsonOf(stale)).code).toBe("REAUTH_REQUIRED");
  });

  describe("adding a password", () => {
    const setPassword = (body: unknown, cookie?: string) => request(app, "/api/v1/me/password", { body, cookie });

    it("lets an account without a password add one and then sign in with it", async () => {
      const cookie = await oidcUser();
      expect((await setPassword({ newPassword: "short" }, cookie)).status).toBe(400);
      expect((await setPassword({ newPassword: "a brand new password" }, cookie)).status).toBe(204);
      const signIn = await api("/sign-in/email", { body: { email: "sso@example.com", password: "a brand new password" } });
      expect(signIn.status).toBe(200);
      const accounts = (await jsonOf(await api("/list-accounts", { cookie }))) as { providerId: string }[];
      expect(accounts.map((account) => account.providerId).sort()).toEqual(["credential", "mock"]);
    });

    it("needs a session from the last 10 minutes", async () => {
      const cookie = await oidcUser();
      test.ctx.db.$client.query("UPDATE session SET created_at = ?").run(Date.now() - 11 * 60 * 1000);
      const stale = await setPassword({ newPassword: "a brand new password" }, cookie);
      expect(stale.status).toBe(403);
      expect((await jsonOf(stale)).error).toBe("reauth_required");
    });

    it("is refused for an account that has a password, for visitors and for API keys", async () => {
      const ada = await createTestUser(test.ctx, { email: "ada@example.com" });
      const has = await setPassword({ newPassword: "a brand new password" }, ada.cookie);
      expect(has.status).toBe(409);
      expect((await setPassword({ newPassword: "a brand new password" })).status).toBe(401);
      const key = await jsonOf(await request(app, "/api/v1/api-keys", { body: { name: "k", scopes: ["profile:write"] }, cookie: ada.cookie }));
      const withKey = await request(app, "/api/v1/me/password", { body: { newPassword: "a brand new password" }, headers: { authorization: `Bearer ${key.secret}` } });
      expect(withKey.status).toBe(403);
    });
  });

  it("does not let the only login method of an account be removed", async () => {
    const cookie = await oidcUser();
    const unlink = await api("/unlink-account", { body: { providerId: "mock" }, cookie });
    expect(unlink.status).toBe(400);
    expect(((await jsonOf(await api("/list-accounts", { cookie }))) as unknown[]).length).toBe(1);
  });
});
