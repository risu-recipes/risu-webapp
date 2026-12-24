import type { MockOidc, MockProfile } from "../test/mockOidc";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "bun:test";
import { createApp } from "../app";
import { markEmailVerified } from "../lib/admin/users";
import { deletedUserId, ensureDeletedUser } from "../lib/auth/account/deletedUser";
import { createInvite, findOpenInvite, revokeInvite } from "../lib/invites/invites";
import { cookieOf, createTestUser, jsonOf, request, testPassword } from "../test/authHelpers";
import { createTestContext } from "../test/createTestContext";
import { expectedRedirectUri, startMockOidc } from "../test/mockOidc";

let mock: MockOidc;
let test: ReturnType<typeof createTestContext>;

beforeAll(() => {
  mock = startMockOidc();
});

afterAll(() => {
  mock.stop();
});

afterEach(() => {
  test?.cleanup();
});

function providerEnv(extra: Record<string, string> = {}): Record<string, string> {
  return {
    RISU_AUTH_OIDC_0_ID: "mock",
    RISU_AUTH_OIDC_0_NAME: "Mock SSO",
    RISU_AUTH_OIDC_0_ICON: "key",
    RISU_AUTH_OIDC_0_DISCOVERY_URL: mock.discoveryUrl,
    RISU_AUTH_OIDC_0_CLIENT_ID: "client",
    RISU_AUTH_OIDC_0_CLIENT_SECRET: "secret",
    ...extra,
  };
}

/** A context whose instance already has an admin (unless `empty`), with the mock as its OIDC provider */
async function setup(env: Record<string, string> = {}, options: { empty?: boolean } = {}) {
  test?.cleanup();
  test = createTestContext({ ...providerEnv(), ...env });
  if (!options.empty) {
    await createTestUser(test.ctx, { email: "admin@example.com" });
  }
  return createApp(test.ctx);
}

type App = Awaited<ReturnType<typeof setup>>;

const newcomer: MockProfile = { sub: "sub-1", email: "new@example.com", name: "New Person" };

/** The whole browser round trip: start the login, "authenticate" at the provider, come back to the callback */
async function oidcLogin(app: App, profile: MockProfile, options: { inviteToken?: string; callbackHeaders?: Record<string, string> } = {}) {
  const start = await request(app, "/api/auth/sign-in/social", {
    body: { provider: "mock", callbackURL: "/home", newUserCallbackURL: "/welcome", errorCallbackURL: "/login-failed" },
    headers: options.inviteToken ? { "x-invite-token": options.inviteToken } : undefined,
  });
  expect(start.status).toBe(200);
  const { url } = await jsonOf(start);
  const state = new URL(url).searchParams.get("state")!;
  const code = mock.issueCode(profile);
  const callback = await request(app, `/api/auth/callback/mock?code=${code}&state=${state}`, { cookie: cookieOf(start), headers: options.callbackHeaders });
  const location = callback.headers.get("location") ?? "";
  return { location, error: new URL(location, "https://x.example").searchParams.get("error"), cookie: cookieOf(callback), authorizationUrl: new URL(url) };
}

/** Starts linking the provider to the signed-in user and comes back from the provider */
async function linkProvider(app: App, cookie: string, profile: MockProfile) {
  const start = await request(app, "/api/auth/link-social", { body: { provider: "mock", callbackURL: "/security", errorCallbackURL: "/security-failed" }, cookie });
  const state = new URL((await jsonOf(start)).url).searchParams.get("state")!;
  const code = mock.issueCode(profile);
  const callback = await request(app, `/api/auth/callback/mock?code=${code}&state=${state}`, { cookie: `${cookie}; ${cookieOf(start)}` });
  const location = callback.headers.get("location") ?? "";
  return { location, error: new URL(location, "https://x.example").searchParams.get("error") };
}

const userRow = (email: string) => test.ctx.db.$client.query("SELECT id, role, email_verified FROM user WHERE email = ?").get(email) as { id: string; role: string; email_verified: number } | null;
const userCount = () => (test.ctx.db.$client.query("SELECT count(*) AS n FROM user").get() as { n: number }).n;
const meRole = async (app: App, cookie: string) => (await jsonOf(await request(app, "/api/v1/me", { cookie }))).user.role;

describe("the provider list", () => {
  it("is shown on the instance endpoint without any secret", async () => {
    const app = await setup();
    const instance = await jsonOf(await request(app, "/api/v1/instance"));
    expect(instance.oidcProviders).toEqual([{ id: "mock", name: "Mock SSO", icon: "key" }]);
    expect(JSON.stringify(instance)).not.toContain("secret");
  });
});

describe("the login round trip", () => {
  it("sends the browser to the provider with PKCE and the callback `<public_url>/api/auth/callback/<id>`", async () => {
    const app = await setup({ RISU_DEFAULTS_REGISTRATION: "open" });
    const login = await oidcLogin(app, newcomer);
    const params = login.authorizationUrl.searchParams;
    expect(login.authorizationUrl.origin).toBe(new URL(mock.discoveryUrl).origin);
    expect(params.get("redirect_uri")).toBe(expectedRedirectUri);
    expect(params.get("client_id")).toBe("client");
    expect(params.get("code_challenge_method")).toBe("S256");
    expect(params.get("code_challenge")).toBeTruthy();
    expect(params.get("scope")).toContain("openid");
    // The code exchange used the matching verifier (the mock refuses it otherwise)
    expect(mock.lastTokenRequest()?.get("code_verifier")).toBeTruthy();
  });

  it("refuses a callback with a state that was never issued, or none", async () => {
    const app = await setup({ RISU_DEFAULTS_REGISTRATION: "open" });
    const code = mock.issueCode(newcomer);
    const forged = await request(app, `/api/auth/callback/mock?code=${code}&state=forged`);
    expect(cookieOf(forged)).not.toContain("session_token");
    const none = await request(app, `/api/auth/callback/mock?code=${code}`);
    expect(cookieOf(none)).not.toContain("session_token");
    expect(userRow("new@example.com")).toBeNull();
  });

  it("refuses an ID token sign-in, which would skip the registration and invite checks of the callback", async () => {
    const app = await setup({ RISU_DEFAULTS_REGISTRATION: "open" });
    const before = userCount();
    const signIn = await request(app, "/api/auth/sign-in/social", { body: { provider: "mock", idToken: { token: "x.y.z" } } });
    expect(signIn.status).toBe(400);
    expect(cookieOf(signIn)).not.toContain("session_token");
    expect(userCount()).toBe(before);
  });

  it("does not know other providers", async () => {
    const app = await setup();
    const response = await request(app, "/api/auth/sign-in/social", { body: { provider: "nope", callbackURL: "/" } });
    expect(response.status).toBeGreaterThanOrEqual(400);
  });
});

describe("new people by registration mode", () => {
  it("open: creates a regular user and signs them in", async () => {
    const app = await setup({ RISU_DEFAULTS_REGISTRATION: "open" });
    const login = await oidcLogin(app, newcomer);
    expect(login.location).toBe("/welcome");
    expect(userRow("new@example.com")).toMatchObject({ role: "user", email_verified: 1 });
    expect(await meRole(app, login.cookie)).toBe("user");
  });

  it("invite: refuses without an invite", async () => {
    const app = await setup();
    const login = await oidcLogin(app, newcomer);
    expect(login.location).toStartWith("/login-failed");
    expect(login.error).toBe("INVITE_REQUIRED");
    expect(login.cookie).not.toContain("session_token");
    expect(userRow("new@example.com")).toBeNull();
  });

  it("closed: refuses, also with an invite", async () => {
    const app = await setup({ RISU_DEFAULTS_REGISTRATION: "closed" });
    const admin = userRow("admin@example.com")!;
    const { link } = createInvite(test.ctx, { createdBy: admin.id });
    expect((await oidcLogin(app, newcomer)).error).toBe("REGISTRATION_CLOSED");
    expect((await oidcLogin(app, newcomer, { inviteToken: new URL(link).searchParams.get("invite")! })).error).toBe("REGISTRATION_CLOSED");
    expect(userRow("new@example.com")).toBeNull();
  });

  it("allow_sign_up: lets new people in whatever the registration mode", async () => {
    for (const registration of ["invite", "closed"]) {
      const app = await setup({ ...providerEnv({ RISU_AUTH_OIDC_0_ALLOW_SIGN_UP: "true" }), RISU_DEFAULTS_REGISTRATION: registration });
      const login = await oidcLogin(app, newcomer);
      expect(login.error).toBeNull();
      expect(userRow("new@example.com")).toMatchObject({ role: "user" });
    }
  });
});

describe("usernames", () => {
  it("gives a new person a username made from the provider's name, numbered when it is taken", async () => {
    const app = await setup({ RISU_DEFAULTS_REGISTRATION: "open" });
    await oidcLogin(app, newcomer);
    await oidcLogin(app, { sub: "sub-2", email: "other@example.com", name: "New Person" });
    await oidcLogin(app, { sub: "sub-3", email: "anon@example.com", name: "!!!" });
    const usernames = test.ctx.db.$client.query("SELECT email, username FROM user ORDER BY created_at").all();
    expect(usernames).toContainEqual({ email: "new@example.com", username: "new-person" });
    expect(usernames).toContainEqual({ email: "other@example.com", username: "new-person2" });
    // No usable letters in the name: the email's local part
    expect(usernames).toContainEqual({ email: "anon@example.com", username: "anon" });
  });
});

describe("names", () => {
  it("fall back to the username when the provider sends no name", async () => {
    const app = await setup({ RISU_DEFAULTS_REGISTRATION: "open" });
    const login = await oidcLogin(app, { sub: "sub-n", email: "jane.doe@example.com", name: "" });
    expect(login.error).toBeNull();
    const row = test.ctx.db.$client.query("SELECT name, username FROM user WHERE email = ?").get("jane.doe@example.com") as { name: string; username: string };
    expect(row.name).toBe(row.username);
    expect(row.name).not.toBe("");
  });
});

describe("reserved addresses", () => {
  it("refuses the placeholder's address, so the placeholder can still be created later", async () => {
    const app = await setup({ RISU_DEFAULTS_REGISTRATION: "open" });
    const login = await oidcLogin(app, { sub: "sub-x", email: "deleted-user@invalid", name: "Sneaky" });
    expect(login.cookie).not.toContain("session_token");
    expect(userRow("deleted-user@invalid")).toBeNull();
    expect(ensureDeletedUser(test.ctx.db)).toBe(deletedUserId);
    expect(userRow("deleted-user@invalid")).toMatchObject({ id: deletedUserId });
  });
});

describe("invites", () => {
  function inviteFor(options: { email?: string } = {}) {
    const admin = userRow("admin@example.com")!;
    const created = createInvite(test.ctx, { createdBy: admin.id, ...options });
    return { id: created.id, token: new URL(created.link).searchParams.get("invite")! };
  }

  it("let a new person in once, and record who used it", async () => {
    const app = await setup();
    const invite = inviteFor();
    expect((await oidcLogin(app, newcomer, { inviteToken: invite.token })).error).toBeNull();
    const used = test.ctx.db.$client.query("SELECT used_at, used_by FROM invites WHERE id = ?").get(invite.id) as { used_at: number | null; used_by: string | null };
    expect(used.used_at).toBeGreaterThan(0);
    expect(used.used_by).toBe(userRow("new@example.com")!.id);

    const second = await oidcLogin(app, { sub: "sub-2", email: "second@example.com" }, { inviteToken: invite.token });
    expect(second.error).toBe("INVITE_REQUIRED");
    expect(userRow("second@example.com")).toBeNull();
  });

  it("are used up while registration is open too, when meant for the address", async () => {
    const app = await setup({ RISU_DEFAULTS_REGISTRATION: "open" });
    const invite = inviteFor({ email: "new@example.com" });
    const elsewhere = inviteFor({ email: "someone@example.com" });
    expect((await oidcLogin(app, newcomer, { inviteToken: invite.token })).error).toBeNull();
    expect(test.ctx.db.$client.query("SELECT used_by FROM invites WHERE id = ?").get(invite.id)).toEqual({ used_by: userRow("new@example.com")!.id });
    // Registration is open, so someone else's invite does not stop the login; it just stays open
    expect((await oidcLogin(app, { sub: "sub-2", email: "second@example.com" }, { inviteToken: elsewhere.token })).error).toBeNull();
    expect(test.ctx.db.$client.query("SELECT used_at FROM invites WHERE id = ?").get(elsewhere.id)).toEqual({ used_at: null });
  });

  it("let only one of two logins that started with the same invite in, when they come back at the same time", async () => {
    const app = await setup();
    const invite = inviteFor();
    const begin = async (profile: MockProfile) => {
      const start = await request(app, "/api/auth/sign-in/social", {
        body: { provider: "mock", callbackURL: "/home", errorCallbackURL: "/login-failed" },
        headers: { "x-invite-token": invite.token },
      });
      const state = new URL((await jsonOf(start)).url).searchParams.get("state")!;
      return () => request(app, `/api/auth/callback/mock?code=${mock.issueCode(profile)}&state=${state}`, { cookie: cookieOf(start) });
    };
    const finishes = [await begin(newcomer), await begin({ sub: "sub-2", email: "second@example.com" })];
    const results = await Promise.all(finishes.map((finish) => finish()));
    const errors = results.map((response) => new URL(response.headers.get("location") ?? "", "https://x.example").searchParams.get("error"));
    expect(errors.toSorted()).toEqual(["INVITE_REQUIRED", null]);
    expect(userCount()).toBe(2);
  });

  it("is used up for OIDC once a password sign-up used it", async () => {
    const app = await setup();
    const invite = inviteFor();
    const signUp = await request(app, "/api/auth/sign-up/email", { body: { email: "first@example.com", password: testPassword, name: "First" }, headers: { "x-invite-token": invite.token } });
    expect(signUp.status).toBe(200);
    expect((await oidcLogin(app, newcomer, { inviteToken: invite.token })).error).toBe("INVITE_REQUIRED");
    expect(userRow("new@example.com")).toBeNull();
  });

  it("must fit the email of the invite", async () => {
    const app = await setup();
    const invite = inviteFor({ email: "meant@example.com" });
    expect((await oidcLogin(app, newcomer, { inviteToken: invite.token })).error).toBe("INVITE_REQUIRED");
    // The failed attempt did not use it up
    expect((await oidcLogin(app, { sub: "sub-m", email: "Meant@Example.com" }, { inviteToken: invite.token })).error).toBeNull();
  });

  it("are refused when revoked, unknown, or only sent on the callback", async () => {
    const app = await setup();
    const revoked = inviteFor();
    revokeInvite(test.ctx.db, revoked.id);
    expect((await oidcLogin(app, newcomer, { inviteToken: revoked.token })).error).toBe("INVITE_REQUIRED");
    expect((await oidcLogin(app, newcomer, { inviteToken: "nonsense" })).error).toBe("INVITE_REQUIRED");
    // A header on the callback request itself is nobody's invite: only the one that started the login counts
    const open = inviteFor();
    const late = await oidcLogin(app, newcomer, { callbackHeaders: { "x-invite-token": open.token } });
    expect(late.error).toBe("INVITE_REQUIRED");
    expect(userRow("new@example.com")).toBeNull();
  });
});

describe("existing accounts", () => {
  const trusted = { RISU_AUTH_OIDC_0_TRUST_EMAIL: "true" };

  it("links a trust_email provider to the account with the same verified email and signs that user in", async () => {
    const app = await setup({ RISU_DEFAULTS_REGISTRATION: "closed", ...trusted });
    const ada = await createTestUser(test.ctx, { email: "ada@example.com" });
    test.ctx.db.$client.query("UPDATE user SET email_verified = 1 WHERE id = ?").run(ada.id);

    const login = await oidcLogin(app, { sub: "ada-sub", email: "ada@example.com" });
    expect(login.error).toBeNull();
    expect(login.location).toBe("/home");
    expect(userCount()).toBe(2);
    const accounts = test.ctx.db.$client.query("SELECT provider_id, account_id FROM account WHERE user_id = ? ORDER BY provider_id").all(ada.id);
    expect(accounts).toEqual([
      { provider_id: "credential", account_id: ada.id },
      { provider_id: "mock", account_id: "ada-sub" },
    ]);
    const me = await jsonOf(await request(app, "/api/v1/me", { cookie: login.cookie }));
    expect(me.user.id).toBe(ada.id);
  });

  it("does not link a trust_email provider when it says the email is not verified", async () => {
    const app = await setup({ RISU_DEFAULTS_REGISTRATION: "open", ...trusted });
    const ada = await createTestUser(test.ctx, { email: "ada@example.com" });
    test.ctx.db.$client.query("UPDATE user SET email_verified = 1 WHERE id = ?").run(ada.id);
    const login = await oidcLogin(app, { sub: "attacker-sub", email: "ada@example.com", email_verified: false });
    expect(login.error).toBe("account_not_linked");
    expect(login.cookie).not.toContain("session_token");
    expect(test.ctx.db.$client.query("SELECT count(*) AS n FROM account WHERE provider_id = 'mock'").get()).toEqual({ n: 0 });
  });

  it("does not link a provider without trust_email by email alone, even when it says the email is verified", async () => {
    const app = await setup({ RISU_DEFAULTS_REGISTRATION: "open" });
    const ada = await createTestUser(test.ctx, { email: "ada@example.com" });
    test.ctx.db.$client.query("UPDATE user SET email_verified = 1 WHERE id = ?").run(ada.id);
    const login = await oidcLogin(app, { sub: "ada-sub", email: "ada@example.com", email_verified: true });
    expect(login.error).toBe("account_not_linked");
    expect(login.cookie).not.toContain("session_token");
    expect(userCount()).toBe(2);
    expect(test.ctx.db.$client.query("SELECT count(*) AS n FROM account WHERE provider_id = 'mock'").get()).toEqual({ n: 0 });
  });

  it("does not link to an account whose email nobody verified, and creates nothing", async () => {
    const app = await setup({ RISU_DEFAULTS_REGISTRATION: "open", ...trusted });
    await createTestUser(test.ctx, { email: "ada@example.com" });
    const login = await oidcLogin(app, { sub: "ada-sub", email: "ada@example.com" });
    expect(login.error).toBe("account_not_linked");
    expect(login.cookie).not.toContain("session_token");
    expect(userCount()).toBe(2);
    expect(test.ctx.db.$client.query("SELECT count(*) AS n FROM account WHERE provider_id = 'mock'").get()).toEqual({ n: 0 });
  });

  it("links an unverified account once an admin marked its email verified (SSO-only instances without SMTP)", async () => {
    const app = await setup({ RISU_DEFAULTS_REGISTRATION: "closed", RISU_AUTH_PASSWORD_LOGIN: "false", ...trusted }, { empty: true });
    // A password account made before password login was turned off
    const ada = { id: "ada" };
    test.ctx.db.$client.run("INSERT INTO user (id, name, username, email, role) VALUES ('ada', 'Ada', 'ada', 'ada@example.com', 'admin')");
    test.ctx.db.$client.run("INSERT INTO account (id, account_id, provider_id, user_id, password, created_at, updated_at) VALUES ('c1', 'ada', 'credential', 'ada', 'hash', 0, 0)");
    expect((await oidcLogin(app, { sub: "ada-sub", email: "ada@example.com" })).error).toBe("account_not_linked");
    await markEmailVerified(test.ctx, ada.id);
    const login = await oidcLogin(app, { sub: "ada-sub", email: "ada@example.com" });
    expect(login.error).toBeNull();
    expect((await jsonOf(await request(app, "/api/v1/me", { cookie: login.cookie }))).user.id).toBe(ada.id);
  });

  it("lets a signed-in user link the provider even when their email is unverified, if the provider's email matches", async () => {
    const app = await setup({ RISU_DEFAULTS_REGISTRATION: "closed" });
    const ada = await createTestUser(test.ctx, { email: "ada@example.com" });
    const link = (profile: MockProfile) => linkProvider(app, ada.cookie, profile);

    expect((await link({ sub: "other-sub", email: "someone.else@example.com" })).error).toBe("email_does_not_match");
    expect((await link({ sub: "ada-sub", email: "ada@example.com" })).error).toBeNull();
    const login = await oidcLogin(app, { sub: "ada-sub", email: "ada@example.com" });
    expect(login.error).toBeNull();
    expect((await jsonOf(await request(app, "/api/v1/me", { cookie: login.cookie }))).user.id).toBe(ada.id);
  });

  it("keeps signing a linked person in without asking about the registration mode again", async () => {
    const app = await setup({ RISU_DEFAULTS_REGISTRATION: "open" });
    expect((await oidcLogin(app, newcomer)).error).toBeNull();
    const { registration } = { registration: "closed" };
    test.ctx.db.$client.query("INSERT OR REPLACE INTO instance_settings (key, value) VALUES ('registration', ?)").run(JSON.stringify(registration));
    const again = await oidcLogin(app, newcomer);
    expect(again.error).toBeNull();
    expect(again.location).toBe("/home");
    expect(userCount()).toBe(2);
  });

  it("keeps a banned user out", async () => {
    const app = await setup({ RISU_DEFAULTS_REGISTRATION: "open" });
    expect((await oidcLogin(app, newcomer)).error).toBeNull();
    test.ctx.db.$client.query("UPDATE user SET banned = 1 WHERE email = 'new@example.com'").run();
    const login = await oidcLogin(app, newcomer);
    expect(login.cookie).not.toContain("session_token");
  });
});

describe("admin_group", () => {
  const env = { RISU_DEFAULTS_REGISTRATION: "open", RISU_AUTH_OIDC_0_ADMIN_GROUP: "risu-admins" };

  it("makes people in the group admin from the first login and takes it away when they leave it", async () => {
    const app = await setup(env);
    const boss = { sub: "boss", email: "boss@example.com" };
    const first = await oidcLogin(app, { ...boss, groups: ["staff", "risu-admins"] });
    expect(await meRole(app, first.cookie)).toBe("admin");

    const { link } = createInvite(test.ctx, { createdBy: userRow("boss@example.com")!.id });
    const later = await oidcLogin(app, { ...boss, groups: ["staff"] });
    expect(await meRole(app, later.cookie)).toBe("user");
    expect(userRow("boss@example.com")!.role).toBe("user");
    // An invite is given on the word of an admin
    expect(findOpenInvite(test.ctx.db, new URL(link).searchParams.get("invite")!)).toBeNull();
  });

  it("promotes an existing regular user who joins the group", async () => {
    const app = await setup(env);
    expect((await oidcLogin(app, { ...newcomer, groups: [] })).error).toBeNull();
    expect(userRow("new@example.com")!.role).toBe("user");
    await oidcLogin(app, { ...newcomer, groups: ["risu-admins"] });
    expect(userRow("new@example.com")!.role).toBe("admin");
  });

  it("changes nothing when the provider sends no groups claim", async () => {
    const app = await setup(env);
    await oidcLogin(app, { ...newcomer, groups: ["risu-admins"] });
    await oidcLogin(app, newcomer);
    expect(userRow("new@example.com")!.role).toBe("admin");
  });

  it("treats an empty group list as not being in the group, but never demotes the last admin", async () => {
    const app = await setup(env);
    test.ctx.db.$client.query("UPDATE user SET role = 'user' WHERE email = 'admin@example.com'").run();
    await oidcLogin(app, { ...newcomer, groups: ["risu-admins"] });
    expect(userRow("new@example.com")!.role).toBe("admin");
    const login = await oidcLogin(app, { ...newcomer, groups: [] });
    expect(login.error).toBeNull();
    expect(userRow("new@example.com")!.role).toBe("admin");
  });

  it("is ignored when admin_group is not set: roles stay managed in the app", async () => {
    const app = await setup({ RISU_DEFAULTS_REGISTRATION: "open" });
    await oidcLogin(app, { ...newcomer, groups: ["risu-admins"] });
    expect(userRow("new@example.com")!.role).toBe("user");
    test.ctx.db.$client.query("UPDATE user SET role = 'admin' WHERE email = 'new@example.com'").run();
    await oidcLogin(app, { ...newcomer, groups: [] });
    expect(userRow("new@example.com")!.role).toBe("admin");
  });
});

describe("the first account", () => {
  it("is created by the first OIDC login when password login is off, as admin, whatever the registration mode", async () => {
    const app = await setup({ RISU_AUTH_PASSWORD_LOGIN: "false", RISU_DEFAULTS_REGISTRATION: "closed" }, { empty: true });
    const instance = await jsonOf(await request(app, "/api/v1/instance"));
    expect(instance).toMatchObject({ needsSetup: true, passwordLogin: false, oidcProviders: [{ id: "mock" }] });

    const login = await oidcLogin(app, newcomer);
    expect(login.error).toBeNull();
    expect(userRow("new@example.com")!.role).toBe("admin");
    expect(await meRole(app, login.cookie)).toBe("admin");
    expect((await jsonOf(await request(app, "/api/v1/instance"))).needsSetup).toBe(false);

    // From now on the normal rules apply
    const next = await oidcLogin(app, { sub: "sub-2", email: "second@example.com" });
    expect(next.error).toBe("REGISTRATION_CLOSED");
  });

  it("is left to the setup page when password login is on", async () => {
    const app = await setup({ RISU_DEFAULTS_REGISTRATION: "open" }, { empty: true });
    const login = await oidcLogin(app, newcomer);
    expect(login.error).toBe("SETUP_REQUIRED");
    expect(userCount()).toBe(0);
    // The setup page still works
    expect((await request(app, "/api/v1/setup", { body: { email: "admin@example.com", password: "correct horse battery" } })).status).toBe(201);
  });

  it("cannot be made through the password setup route when password login is off", async () => {
    const app = await setup({ RISU_AUTH_PASSWORD_LOGIN: "false" }, { empty: true });
    expect((await request(app, "/api/v1/setup", { body: { email: "admin@example.com", password: "correct horse battery" } })).status).toBe(403);
  });
});
