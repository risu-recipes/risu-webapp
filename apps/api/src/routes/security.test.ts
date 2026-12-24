import type { AuthSession, AuthUser } from "../lib/auth/types";
import type { MockOidc } from "../test/mockOidc";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { createApp } from "../app";
import { createApiKey } from "../lib/apiKeys/apiKeys";
import { passwordLockout } from "../lib/auth/password/passwordLockout";
import { setOwnPassword } from "../lib/auth/password/setOwnPassword";
import { rateLimits } from "../lib/http/rateLimits";
import { cookieOf, createTestUser, jsonOf, request, requestWithKey, testPassword } from "../test/authHelpers";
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

  it("can be listed and logged out from a session older than a day", async () => {
    const ada = await createTestUser(test.ctx, { email: "ada@example.com" });
    const other = await signInAgain("ada@example.com");
    test.ctx.db.$client.query("UPDATE session SET created_at = ? WHERE user_id = ?").run(Date.now() - 2 * 24 * 60 * 60 * 1000, ada.id);
    const listed = await api("/list-sessions", { cookie: ada.cookie });
    expect(listed.status).toBe(200);
    expect((await jsonOf(listed)).length).toBeGreaterThanOrEqual(2);
    expect((await api("/revoke-other-sessions", { body: {}, cookie: ada.cookie })).status).toBe(200);
    expect((await request(app, "/api/v1/me", { cookie: other })).status).toBe(401);
  });

  it("records activity within the hour, so the list can say when a session was last used", async () => {
    const ada = await createTestUser(test.ctx, { email: "ada@example.com" });
    const twoHours = 2 * 60 * 60 * 1000;
    test.ctx.db.$client.query("UPDATE session SET updated_at = updated_at - ?, expires_at = expires_at - ? WHERE user_id = ?").run(twoHours, twoHours, ada.id);
    expect((await request(app, "/api/v1/me", { cookie: ada.cookie })).status).toBe(200);
    // Signing up and signing in each made a session; the one in use is the latest
    const row = test.ctx.db.$client.query("SELECT max(updated_at) AS updated_at FROM session WHERE user_id = ?").get(ada.id) as { updated_at: number };
    expect(Date.now() - row.updated_at).toBeLessThan(60 * 1000);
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
    expect((await requestWithKey(app, adaKey.secret, "/api/v1/recipes")).status).toBe(401);
    expect((await requestWithKey(app, bobKey.secret, "/api/v1/recipes")).status).toBe(200);
  });

  it("keeps the API keys when a sign-out of other sessions fails", async () => {
    const ada = await createTestUser(test.ctx, { email: "ada@example.com" });
    const adaKey = createApiKey(test.ctx.db, ada.id, { name: "Script", scopes: ["recipes:read"] });
    expect((await api("/revoke-other-sessions", { body: {} })).status).toBe(401);
    expect((await requestWithKey(app, adaKey.secret, "/api/v1/recipes")).status).toBe(200);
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
    expect((await requestWithKey(app, adaKey.secret, "/api/v1/recipes")).status).toBe(200);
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

  it("are not let through when they arrive all at once", async () => {
    await createTestUser(test.ctx, { email: "ada@example.com" });
    const guesses = await Promise.all(Array.from({ length: 30 }, (_, index) => signIn("ada@example.com", "wrong guess", `198.51.100.${index}`)));
    expect(guesses.filter((response) => response.status === 401)).toHaveLength(maxFailures);
    expect(guesses.filter((response) => response.status === 429)).toHaveLength(30 - maxFailures);
    expect(test.logs.filter((entry) => entry.message === "Password checks locked after too many wrong passwords")).toHaveLength(1);

    const bob = await createTestUser(test.ctx);
    const deletions = await Promise.all(Array.from({ length: 30 }, () => request(app, "/api/v1/me/delete", { body: { password: "wrong guess" }, cookie: bob.cookie })));
    expect(deletions.filter((response) => response.status === 403)).toHaveLength(maxFailures);
  });

  it("are not counted when the password was not checked", async () => {
    await createTestUser(test.ctx, { email: "ada@example.com" });
    await createTestUser(test.ctx, { email: "banned@example.com", banned: true });
    for (let index = 0; index <= maxFailures; index++) {
      expect((await request(app, "/api/auth/sign-in/email", { body: { email: "ada@example.com" } })).status).toBe(400);
      expect((await signIn("banned@example.com", testPassword)).status).toBe(403);
    }
    expect((await signIn("ada@example.com", testPassword)).status).toBe(200);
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

  it.each([
    ["deleting the account", "/api/v1/me/delete", (password: string) => ({ password }), 403],
    ["changing the email", "/api/auth/change-email", (password: string) => ({ newEmail: "new@example.com", currentPassword: password }), 403],
    ["turning on 2FA", "/api/auth/two-factor/enable", (password: string) => ({ password }), 400],
    ["turning off 2FA", "/api/auth/two-factor/disable", (password: string) => ({ password }), 400],
  ] as const)("when %s lock it too, also for the sign-in", async (_, path, body, wrongStatus) => {
    const ada = await createTestUser(test.ctx, { email: "ada@example.com" });
    for (let index = 0; index < maxFailures; index++) {
      expect((await request(app, path, { body: body("wrong guess"), cookie: ada.cookie, peerIp: `198.51.100.${index}` })).status).toBe(wrongStatus);
    }
    const locked = await request(app, path, { body: body(testPassword), cookie: ada.cookie });
    expect(locked.status).toBe(429);
    expect(Number(locked.headers.get("retry-after"))).toBeGreaterThan(0);
    expect((await signIn("ada@example.com", testPassword)).status).toBe(429);
    expect((await request(app, "/api/v1/me", { cookie: ada.cookie })).status).toBe(200);
  });

  it.each([
    ["deleting the account", "/api/v1/me/delete", {}],
    ["changing the email", "/api/auth/change-email", { newEmail: "new@example.com" }],
  ] as const)("are not counted when %s is sent without a password", async (_, path, body) => {
    const ada = await createTestUser(test.ctx, { email: "ada@example.com" });
    for (let index = 0; index <= maxFailures; index++) {
      expect((await request(app, path, { body, cookie: ada.cookie })).status).toBe(403);
    }
    expect((await signIn("ada@example.com", testPassword)).status).toBe(200);
  });

  it("cannot be tried out through Better Auth's bare password check", async () => {
    const ada = await createTestUser(test.ctx, { email: "ada@example.com" });
    expect((await api("/verify-password", { body: { password: testPassword }, cookie: ada.cookie })).status).toBe(404);
    expect((await api("/verify-password", { body: { password: "wrong guess" }, cookie: ada.cookie })).status).toBe(404);
  });
});

describe("changing the email", () => {
  it("says a taken address cannot be used when it would change at once (no SMTP), and changes nothing", async () => {
    const ada = await createTestUser(test.ctx, { email: "ada@example.com" });
    await createTestUser(test.ctx, { email: "bob@example.com" });
    const taken = await api("/change-email", { body: { newEmail: "Bob@Example.com", currentPassword: testPassword }, cookie: ada.cookie });
    expect(taken.status).toBe(422);
    expect((await jsonOf(taken)).code).toBe("USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL");
    expect((await jsonOf(await request(app, "/api/v1/me", { cookie: ada.cookie }))).user.email).toBe("ada@example.com");
    // Without the right password nothing is told
    expect((await api("/change-email", { body: { newEmail: "bob@example.com", currentPassword: "wrong guess" }, cookie: ada.cookie })).status).toBe(403);
  });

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

    it("is refused while password login is off", async () => {
      const ctx = { ...test.ctx, config: { ...test.ctx.config, auth: { ...test.ctx.config.auth, password_login: false } } };
      const attempt = setOwnPassword(ctx, { user: { id: "u1" } as AuthUser, session: { createdAt: new Date() } as AuthSession, headers: new Headers(), newPassword: "a brand new password" });
      await expect(attempt).rejects.toMatchObject({ status: 409, code: "conflict" });
    });

    it("is refused for an account that has a password, for visitors and for API keys", async () => {
      const ada = await createTestUser(test.ctx, { email: "ada@example.com" });
      const has = await setPassword({ newPassword: "a brand new password" }, ada.cookie);
      expect(has.status).toBe(409);
      expect((await setPassword({ newPassword: "a brand new password" })).status).toBe(401);
      const key = await jsonOf(await request(app, "/api/v1/api-keys", { body: { name: "k", scopes: ["profile:write"] }, cookie: ada.cookie }));
      const withKey = await requestWithKey(app, key.secret, "/api/v1/me/password", { body: { newPassword: "a brand new password" } });
      expect(withKey.status).toBe(403);
    });
  });

  describe("unlinking a provider", () => {
    async function withPasswordToo() {
      const cookie = await oidcUser();
      expect((await request(app, "/api/v1/me/password", { body: { newPassword: "a brand new password" }, cookie })).status).toBe(204);
      const accounts = (await jsonOf(await api("/list-accounts", { cookie }))) as { id: string; providerId: string }[];
      return { cookie, accountId: accounts.find((account) => account.providerId === "mock")!.id };
    }
    const providers = () => test.ctx.db.$client.query("SELECT count(*) AS n FROM account WHERE provider_id = 'mock'").get() as { n: number };

    it("needs the current password of an account that has one, also in a session older than a day", async () => {
      const { cookie, accountId } = await withPasswordToo();
      test.ctx.db.$client.query("UPDATE session SET created_at = ?").run(Date.now() - 2 * 24 * 60 * 60 * 1000);
      const without = await api("/unlink-account", { body: { accountId }, cookie });
      expect(without.status).toBe(403);
      expect((await jsonOf(without)).code).toBe("WRONG_PASSWORD");
      expect((await api("/unlink-account", { body: { accountId, currentPassword: "wrong password" }, cookie })).status).toBe(403);
      expect(providers().n).toBe(1);
      expect((await api("/unlink-account", { body: { accountId, currentPassword: "a brand new password" }, cookie })).status).toBe(200);
      expect(providers().n).toBe(0);
    });

    it("asks an account without a password for a session from the last 10 minutes", async () => {
      const cookie = await oidcUser();
      const accountId = ((await jsonOf(await api("/list-accounts", { cookie }))) as { id: string }[])[0]!.id;
      test.ctx.db.$client.query("UPDATE session SET created_at = ?").run(Date.now() - 11 * 60 * 1000);
      const stale = await api("/unlink-account", { body: { accountId }, cookie });
      expect(stale.status).toBe(403);
      expect((await jsonOf(stale)).code).toBe("REAUTH_REQUIRED");
    });
  });

  it("does not let the last usable login method be removed, counting no provider the instance dropped", async () => {
    const ada = await createTestUser(test.ctx, { email: "ada@example.com" });
    const now = Date.now();
    test.ctx.db.$client.query("INSERT INTO account (id, account_id, provider_id, user_id, created_at, updated_at) VALUES ('gone-1', 'x', 'gone', ?, ?, ?)").run(ada.id, now, now);
    const accounts = (await jsonOf(await api("/list-accounts", { cookie: ada.cookie }))) as { id: string; providerId: string }[];
    const credential = accounts.find((account) => account.providerId === "credential")!;
    const refused = await api("/unlink-account", { body: { accountId: credential.id, currentPassword: testPassword }, cookie: ada.cookie });
    expect(refused.status).toBe(400);
    expect((await jsonOf(refused)).code).toBe("LAST_LOGIN_METHOD");
    // The dropped provider itself may go, the password stays
    expect((await api("/unlink-account", { body: { accountId: "gone-1", currentPassword: testPassword }, cookie: ada.cookie })).status).toBe(200);
  });

  it("does not let the only login method of an account be removed", async () => {
    const cookie = await oidcUser();
    const unlink = await api("/unlink-account", { body: { providerId: "mock" }, cookie });
    expect(unlink.status).toBe(400);
    expect(((await jsonOf(await api("/list-accounts", { cookie }))) as unknown[]).length).toBe(1);
  });
});
