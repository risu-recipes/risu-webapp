import { afterEach, describe, expect, it } from "bun:test";
import { createApp } from "../app";
import { passwordLockout } from "../lib/auth/password/passwordLockout";
import { configuredRateLimits, rateLimits } from "../lib/http/rateLimits";
import { createInvite } from "../lib/invites/invites";
import { createTestUser, jsonOf, request, testPassword } from "../test/authHelpers";
import { createTestContext } from "../test/createTestContext";

let test: ReturnType<typeof createTestContext>;

afterEach(() => {
  test?.cleanup();
});

async function setup(env: Record<string, string> = {}) {
  test?.cleanup();
  test = createTestContext({ RISU_AUTH_RATE_LIMIT_ENABLED: "true", ...env });
  await createTestUser(test.ctx, { email: "ada@example.com" });
  return createApp(test.ctx);
}

type App = Awaited<ReturnType<typeof setup>>;

// Wrong passwords go to a new address each time: one address takes 10 before its own lockout (lib/auth/password/passwordLockout.ts)
function signIn(app: App, options: { peerIp?: string; forwardedFor?: string; password?: string } = {}) {
  const email = options.password ? "ada@example.com" : `guess-${crypto.randomUUID().slice(0, 8)}@example.com`;
  return request(app, "/api/auth/sign-in/email", {
    body: { email, password: options.password ?? "wrong password" },
    peerIp: options.peerIp,
    headers: options.forwardedFor ? { "x-forwarded-for": options.forwardedFor } : undefined,
  });
}

function repeated(count: number, status: number): number[] {
  return Array.from({ length: count }).fill(status) as number[];
}

async function statuses(count: number, send: (index: number) => Response | Promise<Response>): Promise<number[]> {
  const result: number[] = [];
  for (let index = 0; index < count; index++) {
    result.push((await send(index)).status);
  }
  return result;
}

describe("sign-in", () => {
  it("blocks a client after too many attempts, with 429", async () => {
    const app = await setup();
    const { max } = rateLimits.signIn;
    expect(await statuses(max, () => signIn(app, { peerIp: "203.0.113.9" }))).toEqual(repeated(max, 401));
    const blocked = await signIn(app, { peerIp: "203.0.113.9" });
    expect(blocked.status).toBe(429);
    const wait = Number(blocked.headers.get("retry-after"));
    expect(wait).toBeGreaterThan(0);
    expect(wait).toBeLessThanOrEqual(rateLimits.signIn.window);
    expect(await jsonOf(blocked)).toMatchObject({ retryAfter: wait });
    // Even the right password is refused while blocked
    expect((await signIn(app, { peerIp: "203.0.113.9", password: testPassword })).status).toBe(429);
  });

  it("does not block other clients", async () => {
    const app = await setup();
    for (let index = 0; index < rateLimits.signIn.max + 1; index++) {
      await signIn(app, { peerIp: "203.0.113.9" });
    }
    expect((await signIn(app, { peerIp: "203.0.113.10", password: testPassword })).status).toBe(200);
  });

  it("is off when auth.rate_limit.enabled is false", async () => {
    const app = await setup({ RISU_AUTH_RATE_LIMIT_ENABLED: "false" });
    const result = await statuses(rateLimits.signIn.max + 5, () => signIn(app, { peerIp: "203.0.113.9" }));
    expect(result).toEqual(repeated(rateLimits.signIn.max + 5, 401));
  });
});

describe("the password lockout", () => {
  it("stays on when auth.rate_limit.enabled is false", async () => {
    const app = await setup({ RISU_AUTH_RATE_LIMIT_ENABLED: "false" });
    const attempt = (password: string, index: number) => request(app, "/api/auth/sign-in/email", { body: { email: "ada@example.com", password }, peerIp: `198.51.100.${index}` });
    expect(await statuses(passwordLockout.maxFailures, (index) => attempt("wrong password", index))).toEqual(repeated(passwordLockout.maxFailures, 401));
    const locked = await attempt(testPassword, 99);
    expect(locked.status).toBe(429);
    const wait = Number(locked.headers.get("retry-after"));
    expect(wait).toBeGreaterThan(passwordLockout.windowSeconds - 60);
    expect(wait).toBeLessThanOrEqual(passwordLockout.windowSeconds);
    expect(await jsonOf(locked)).toMatchObject({ code: "PASSWORD_LOCKED", retryAfter: wait });
  });
});

describe("the client address", () => {
  it("ignores X-Forwarded-For from a peer that is not a trusted proxy", async () => {
    const app = await setup({ RISU_SERVER_TRUSTED_PROXIES: "10.0.0.0/8" });
    const result = await statuses(rateLimits.signIn.max + 1, (index) => signIn(app, { peerIp: "203.0.113.9", forwardedFor: `198.51.100.${index}` }));
    expect(result.at(-1)).toBe(429);
  });

  it("ignores X-Forwarded-For when no proxy is trusted at all", async () => {
    const app = await setup();
    const result = await statuses(rateLimits.signIn.max + 1, (index) => signIn(app, { peerIp: "10.0.0.5", forwardedFor: `198.51.100.${index}` }));
    expect(result.at(-1)).toBe(429);
  });

  it("separates the clients behind a trusted proxy by X-Forwarded-For", async () => {
    const app = await setup({ RISU_SERVER_TRUSTED_PROXIES: "10.0.0.0/8" });
    const { max } = rateLimits.signIn;
    // One client behind the proxy uses its budget up
    await statuses(max + 1, () => signIn(app, { peerIp: "10.0.0.5", forwardedFor: "198.51.100.1" }));
    expect((await signIn(app, { peerIp: "10.0.0.5", forwardedFor: "198.51.100.1" })).status).toBe(429);
    // Another one is not affected, also not through another proxy address
    expect((await signIn(app, { peerIp: "10.0.0.5", forwardedFor: "198.51.100.2" })).status).toBe(401);
    expect((await signIn(app, { peerIp: "10.1.2.3", forwardedFor: "198.51.100.2, 10.0.0.5" })).status).toBe(401);
  });

  it("cannot be bypassed by a client prepending addresses behind a trusted proxy", async () => {
    const app = await setup({ RISU_SERVER_TRUSTED_PROXIES: "10.0.0.0/8" });
    // The proxy appends the real client (198.51.100.1) to what the client sent
    const result = await statuses(rateLimits.signIn.max + 1, (index) => signIn(app, { peerIp: "10.0.0.5", forwardedFor: `6.6.6.${index}, 198.51.100.1` }));
    expect(result.at(-1)).toBe(429);
  });

  it("records the resolved address on the session, not a client's header", async () => {
    const app = await setup({ RISU_SERVER_TRUSTED_PROXIES: "10.0.0.0/8" });
    await signIn(app, { peerIp: "203.0.113.9", forwardedFor: "198.51.100.1", password: testPassword });
    await signIn(app, { peerIp: "10.0.0.5", forwardedFor: "198.51.100.7", password: testPassword });
    const sessions = test.ctx.db.$client.query("SELECT ip_address FROM session ORDER BY created_at DESC LIMIT 2").all();
    expect(sessions).toEqual([{ ip_address: "198.51.100.7" }, { ip_address: "203.0.113.9" }]);
  });

  it("does not let a client send the internal address header", async () => {
    const app = await setup();
    const { max } = rateLimits.signIn;
    const result = await statuses(max + 1, (index) =>
      request(app, "/api/auth/sign-in/email", { body: { email: "ada@example.com", password: "x" }, peerIp: "203.0.113.9", headers: { "x-risu-client-ip": `198.51.100.${index}` } }));
    expect(result.at(-1)).toBe(429);
  });
});

describe("made-up API keys", () => {
  const withKey = (app: App, peerIp: string) => request(app, "/api/v1/me", { headers: { authorization: `Bearer risu_${crypto.randomUUID()}` }, peerIp });

  it("are limited per client address, and kept out of the log at the default level", async () => {
    const app = await setup();
    const { max } = rateLimits.refusedBearer;
    test.logs.length = 0;
    expect(await statuses(max, () => withKey(app, "203.0.113.9"))).toEqual(repeated(max, 401));
    expect((await withKey(app, "203.0.113.9")).status).toBe(429);
    expect((await withKey(app, "198.51.100.1")).status).toBe(401);
    expect(test.logs.filter((entry) => entry.message.includes("API key"))).toEqual([]);
  });
});

describe("other routes", () => {
  it("limits sign-up", async () => {
    const app = await setup({ RISU_DEFAULTS_REGISTRATION: "open" });
    const signUp = (index: number) =>
      request(app, "/api/auth/sign-up/email", { body: { email: `n${index}@example.com`, password: testPassword, name: "N" }, peerIp: "203.0.113.9" });
    const result = await statuses(rateLimits.signUp.max + 1, signUp);
    expect(result.slice(0, -1)).toEqual(repeated(rateLimits.signUp.max, 200));
    expect(result.at(-1)).toBe(429);
  });

  it("limits the request for a password reset link", async () => {
    const app = await setup();
    const reset = (index: number) => request(app, "/api/auth/request-password-reset", { body: { email: `person${index}@example.com`, redirectTo: "/reset-password" }, peerIp: "203.0.113.9" });
    const result = await statuses(rateLimits.passwordResetRequest.max + 1, reset);
    expect(result.at(-1)).toBe(429);
    expect(result.slice(0, -1).every((status) => status === 200)).toBe(true);
  });

  it("limits reset mails per address, whether it has an account or not, from any client address", async () => {
    const app = await setup();
    const reset = (email: string, index: number) => request(app, "/api/auth/request-password-reset", { body: { email, redirectTo: "/reset-password" }, peerIp: `198.51.100.${index}` });
    for (const email of ["ada@example.com", "nobody@example.com"]) {
      const result = await statuses(rateLimits.resetMail.max + 1, (index) => reset(index === 0 ? email.toUpperCase() : email, index));
      expect(result).toEqual([...repeated(rateLimits.resetMail.max, 200), 429]);
    }
    const blocked = await reset("ada@example.com", 50);
    const wait = Number(blocked.headers.get("retry-after"));
    expect(wait).toBeGreaterThan(rateLimits.resetMail.window - 60);
    expect(wait).toBeLessThanOrEqual(rateLimits.resetMail.window);
    expect(await jsonOf(blocked)).toMatchObject({ code: "RESET_MAIL_LIMIT", retryAfter: wait });
    expect((await reset("bob@example.com", 51)).status).toBe(200);
  });

  it("limits verification mails per address, whether it has an account or not, from any client address", async () => {
    const app = await setup({ RISU_EMAIL_SMTP_HOST: "smtp.example.com", RISU_EMAIL_SMTP_USERNAME: "u", RISU_EMAIL_SMTP_PASSWORD: "p", RISU_EMAIL_FROM: "Recipes <recipes@example.com>" });
    const again = (email: string, index: number) => request(app, "/api/auth/send-verification-email", { body: { email, callbackURL: "/" }, peerIp: `198.51.100.${index}` });
    for (const email of ["ada@example.com", "nobody@example.com"]) {
      const result = await statuses(rateLimits.verifyMail.max + 1, (index) => again(index === 0 ? email.toUpperCase() : email, index));
      expect(result.slice(0, rateLimits.verifyMail.max).every((status) => status === 200)).toBe(true);
      expect(result.at(-1)).toBe(429);
    }
    const blocked = await again("ada@example.com", 50);
    const wait = Number(blocked.headers.get("retry-after"));
    expect(wait).toBeGreaterThan(rateLimits.verifyMail.window - 60);
    expect(await jsonOf(blocked)).toMatchObject({ code: "VERIFY_MAIL_LIMIT", retryAfter: wait });
    expect((await again("bob@example.com", 51)).status).toBe(200);
  });

  it("limits the code check of the second sign-in step", async () => {
    const app = await setup();
    const verify = () => request(app, "/api/auth/two-factor/verify-totp", { body: { code: "123456" }, peerIp: "203.0.113.9" });
    const result = await statuses(rateLimits.twoFactor.max + 1, verify);
    expect(result.at(-1)).toBe(429);
  });

  it("limits the setup route with the shared error shape", async () => {
    test?.cleanup();
    test = createTestContext({ RISU_AUTH_RATE_LIMIT_ENABLED: "true" });
    const app = createApp(test.ctx);
    const attempt = () => request(app, "/api/v1/setup", { body: { email: "nope" }, peerIp: "203.0.113.9" });
    const result = await statuses(rateLimits.setup.max, attempt);
    expect(result).toEqual(repeated(rateLimits.setup.max, 400));
    const blocked = await attempt();
    expect(blocked.status).toBe(429);
    expect(await jsonOf(blocked)).toMatchObject({ error: "rate_limited" });
    expect(Number(blocked.headers.get("retry-after"))).toBeGreaterThan(0);
    // Reading the status stays open
    expect((await request(app, "/api/v1/setup", { peerIp: "203.0.113.9" })).status).toBe(200);
  });

  it("limits checking invite tokens", async () => {
    const app = await setup();
    const admin = test.ctx.db.$client.query("SELECT id FROM user").get() as { id: string };
    const { link } = createInvite(test.ctx, { createdBy: admin.id });
    const token = new URL(link).searchParams.get("invite")!;
    const check = (guess: string) => request(app, `/api/v1/invites/${guess}`, { peerIp: "203.0.113.9" });
    const result = await statuses(rateLimits.inviteCheck.max, (index) => check(index === 0 ? token : `guess${index}`));
    expect(result).toEqual(repeated(rateLimits.inviteCheck.max, 200));
    const blocked = await check(token);
    expect(blocked.status).toBe(429);
    expect(await jsonOf(blocked)).toMatchObject({ error: "rate_limited" });
  });

  it("limits password guesses when deleting an account", async () => {
    const app = await setup();
    const user = await createTestUser(test.ctx);
    const attempt = () => request(app, "/api/v1/me/delete", { body: { password: "wrong password" }, cookie: user.cookie, peerIp: "203.0.113.9" });
    expect(await statuses(rateLimits.accountDelete.max, attempt)).toEqual(repeated(rateLimits.accountDelete.max, 403));
    expect((await attempt()).status).toBe(429);
  });

  it("limits picture uploads per user, counted over avatars, covers and step pictures", async () => {
    const app = await setup();
    const user = await createTestUser(test.ctx);
    const other = await createTestUser(test.ctx);
    const upload = (cookie: string, index: number) => request(app, "/api/v1/me/avatar", { method: "PUT", body: "not a picture", cookie, peerIp: `198.51.100.${index}` });
    const { max } = configuredRateLimits(test.ctx.config).upload;
    expect(max).toBe(30);
    const result = await statuses(max + 1, (index) => upload(user.cookie, index));
    expect(result.slice(0, -1).every((status) => status !== 429)).toBe(true);
    expect(result.at(-1)).toBe(429);
    const cover = await request(app, "/api/v1/recipes/some-id/cover", { method: "PUT", body: "x", cookie: user.cookie });
    expect(cover.status).toBe(429);
    expect(Number(cover.headers.get("retry-after"))).toBeGreaterThan(9 * 60);
    expect((await upload(other.cookie, 0)).status).not.toBe(429);
  });

  it("takes the upload limit from auth.rate_limit.uploads_per_10_minutes", async () => {
    const app = await setup({ RISU_AUTH_RATE_LIMIT_UPLOADS_PER_10_MINUTES: "2" });
    const user = await createTestUser(test.ctx);
    const upload = () => request(app, "/api/v1/me/avatar", { method: "PUT", body: "not a picture", cookie: user.cookie });
    const result = await statuses(3, upload);
    expect(result.slice(0, 2).every((status) => status !== 429)).toBe(true);
    expect(result[2]).toBe(429);
  });

  it("limits household invites per household and day", async () => {
    const app = await setup();
    const manager = await createTestUser(test.ctx);
    await request(app, "/api/v1/household", { body: { name: "Home" }, cookie: manager.cookie });
    const invite = (index: number) => request(app, "/api/v1/household/invites", { body: {}, cookie: manager.cookie, peerIp: `198.51.100.${index}` });
    const result = await statuses(rateLimits.householdInvite.max + 1, invite);
    expect(result).toEqual([...repeated(rateLimits.householdInvite.max, 201), 429]);
    const blocked = await invite(99);
    expect(await jsonOf(blocked)).toMatchObject({ error: "rate_limited" });
    expect(Number(blocked.headers.get("retry-after"))).toBeGreaterThan(23 * 60 * 60);
  });

  it("does not give a person new household invites with a new household", async () => {
    const app = await setup();
    const manager = await createTestUser(test.ctx);
    const inviteFromNewHousehold = async () => {
      await request(app, "/api/v1/household", { body: { name: "Home" }, cookie: manager.cookie });
      const invited = await request(app, "/api/v1/household/invites", { body: {}, cookie: manager.cookie });
      await request(app, "/api/v1/household/leave", { method: "POST", cookie: manager.cookie });
      return invited;
    };
    const result = await statuses(rateLimits.householdInvite.max + 1, inviteFromNewHousehold);
    expect(result).toEqual([...repeated(rateLimits.householdInvite.max, 201), 429]);
  });
});
