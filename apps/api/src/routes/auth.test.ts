import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { createApp } from "../app";
import { cookieOf, createTestUser, jsonOf, request, testOrigin, testPassword } from "../test/authHelpers";
import { createTestContext } from "../test/createTestContext";

let test: ReturnType<typeof createTestContext>;

beforeEach(() => {
  test = createTestContext({ RISU_DEFAULTS_REGISTRATION: "open" });
});

afterEach(() => {
  test.cleanup();
});

describe("/api/auth", () => {
  it("rejects sign-up while the instance has no user (setup comes first)", async () => {
    const app = createApp(test.ctx);
    const response = await request(app, "/api/auth/sign-up/email", { body: { email: "a@example.com", password: testPassword, name: "A" } });
    expect(response.status).toBe(403);
    expect(test.ctx.db.$client.query("SELECT count(*) AS n FROM user").get()).toEqual({ n: 0 });
  });

  it("signs up as a regular user, signs out and signs in again", async () => {
    await createTestUser(test.ctx, { email: "first@example.com" });
    const app = createApp(test.ctx);

    const signUp = await request(app, "/api/auth/sign-up/email", { body: { email: "new@example.com", password: testPassword, name: "New" } });
    expect(signUp.status).toBe(200);
    const cookie = cookieOf(signUp);
    expect(cookie).toContain("better-auth.session_token");

    const me = await request(app, "/api/v1/me", { cookie });
    expect(me.status).toBe(200);
    expect((await jsonOf(me)).user).toMatchObject({ email: "new@example.com", role: "user" });

    const signOut = await request(app, "/api/auth/sign-out", { method: "POST", body: {}, cookie });
    expect(signOut.status).toBe(200);
    expect((await request(app, "/api/v1/me", { cookie })).status).toBe(401);

    const signIn = await request(app, "/api/auth/sign-in/email", { body: { email: "new@example.com", password: testPassword } });
    expect(signIn.status).toBe(200);
    expect((await request(app, "/api/v1/me", { cookie: cookieOf(signIn) })).status).toBe(200);
  });

  it("rejects a wrong password and a duplicate email", async () => {
    await createTestUser(test.ctx, { email: "first@example.com" });
    const app = createApp(test.ctx);
    const wrong = await request(app, "/api/auth/sign-in/email", { body: { email: "first@example.com", password: "not the password" } });
    expect(wrong.status).toBe(401);
    const duplicate = await request(app, "/api/auth/sign-up/email", { body: { email: "first@example.com", password: testPassword, name: "Again" } });
    expect(duplicate.status).toBeGreaterThanOrEqual(400);
  });

  it("does not let sign-up choose the role", async () => {
    await createTestUser(test.ctx);
    const app = createApp(test.ctx);
    const response = await request(app, "/api/auth/sign-up/email", { body: { email: "sneaky@example.com", password: testPassword, name: "S", role: "admin" } });
    // Either refused outright or created without the role
    if (response.ok) {
      const me = await request(app, "/api/v1/me", { cookie: cookieOf(response) });
      expect((await jsonOf(me)).user.role).toBe("user");
    } else {
      expect(test.ctx.db.$client.query("SELECT count(*) AS n FROM user WHERE email = 'sneaky@example.com'").get()).toEqual({ n: 0 });
    }
  });

  it("makes the first user an admin whatever way it is created", async () => {
    const first = await createTestUser(test.ctx);
    const second = await createTestUser(test.ctx);
    const app = createApp(test.ctx);
    expect((await jsonOf(await request(app, "/api/v1/me", { cookie: first.cookie }))).user.role).toBe("admin");
    expect((await jsonOf(await request(app, "/api/v1/me", { cookie: second.cookie }))).user.role).toBe("user");
  });

  it("marks cookies secure for an https public url only", async () => {
    await createTestUser(test.ctx);
    const secure = await request(createApp(test.ctx), "/api/auth/sign-up/email", { body: { email: "s@example.com", password: testPassword, name: "S" } });
    expect(secure.headers.getSetCookie().join("\n")).toContain("Secure");

    const plain = createTestContext({ RISU_SERVER_PUBLIC_URL: "http://localhost:3000", RISU_DEFAULTS_REGISTRATION: "open" });
    try {
      await createTestUser(plain.ctx);
      const response = await createApp(plain.ctx).request("/api/auth/sign-up/email", {
        method: "POST",
        headers: { "content-type": "application/json", "origin": "http://localhost:3000" },
        body: JSON.stringify({ email: "p@example.com", password: testPassword, name: "P" }),
      });
      expect(response.status).toBe(200);
      const cookies = response.headers.getSetCookie().join("\n");
      expect(cookies).toContain("better-auth.session_token");
      expect(cookies).not.toContain("Secure");
    } finally {
      plain.cleanup();
    }
  });

  it("uses auth.session_days for the session lifetime", async () => {
    const short = createTestContext({ RISU_AUTH_SESSION_DAYS: "1" });
    try {
      const user = await createTestUser(short.ctx);
      const row = short.ctx.db.$client.query("SELECT expires_at, created_at FROM session").get() as { expires_at: number; created_at: number };
      expect(row.expires_at - row.created_at).toBeCloseTo(24 * 60 * 60 * 1000, -4);
      expect(user.cookie).not.toBe("");
    } finally {
      short.cleanup();
    }
  });

  it("keeps the moved session's cookie off answers that a shared cache may keep for everybody", async () => {
    const test = createTestContext({ RISU_AUTH_SESSION_DAYS: "30" });
    try {
      const user = await createTestUser(test.ctx);
      const app = createApp(test.ctx);
      const age = () => test.ctx.db.$client.query("UPDATE session SET expires_at = ?").run(Date.now() + 24 * 60 * 60 * 1000);
      age();
      const shared = await request(app, "/api/v1/openapi.json", { cookie: user.cookie });
      expect(shared.status).toBe(200);
      expect(shared.headers.get("cache-control")).toContain("public");
      expect(shared.headers.getSetCookie()).toEqual([]);
      // The answer that says "nothing changed" is kept by caches as well
      age();
      const unchanged = await request(app, "/api/v1/openapi.json", { cookie: user.cookie, headers: { "if-none-match": shared.headers.get("etag")! } });
      expect(unchanged.status).toBe(304);
      expect(unchanged.headers.getSetCookie()).toEqual([]);
      age();
      const own = await request(app, "/api/v1/me", { cookie: user.cookie });
      expect(own.headers.getSetCookie().some((line) => line.includes("session_token="))).toBe(true);
    } finally {
      test.cleanup();
    }
  });

  it("slides the session: using it after a day moves its end and sends the cookie again with the new lifetime", async () => {
    const test = createTestContext({ RISU_AUTH_SESSION_DAYS: "30" });
    try {
      const user = await createTestUser(test.ctx);
      const dayMs = 24 * 60 * 60 * 1000;
      // As if the session was made 29 days ago
      test.ctx.db.$client.query("UPDATE session SET expires_at = ?").run(Date.now() + dayMs);
      const response = await request(createApp(test.ctx), "/api/v1/me", { cookie: user.cookie });
      expect(response.status).toBe(200);
      const cookie = response.headers.getSetCookie().find((line) => line.includes("session_token="));
      expect(cookie).toContain(`Max-Age=${30 * 24 * 60 * 60}`);
      const row = test.ctx.db.$client.query("SELECT max(expires_at) AS expires_at FROM session").get() as { expires_at: number };
      expect(row.expires_at - Date.now()).toBeGreaterThan(29 * dayMs);
    } finally {
      test.cleanup();
    }
  });

  it("turns email and password sign-in off with auth.password_login", async () => {
    const off = createTestContext({ RISU_AUTH_PASSWORD_LOGIN: "false" });
    try {
      const response = await request(createApp(off.ctx), "/api/auth/sign-in/email", { body: { email: "a@example.com", password: testPassword } });
      expect(response.status).toBeGreaterThanOrEqual(400);
      const signUp = await request(createApp(off.ctx), "/api/auth/sign-up/email", { body: { email: "a@example.com", password: testPassword, name: "A" } });
      expect(signUp.status).toBeGreaterThanOrEqual(400);
    } finally {
      off.cleanup();
    }
  });

  it("ignores profile fields sent to Better Auth's own routes, which skip our validation", async () => {
    const { cookie, id } = await createTestUser(test.ctx, { email: "first@example.com" });
    const app = createApp(test.ctx);
    await app.request("/api/auth/update-user", {
      method: "POST",
      headers: { "content-type": "application/json", "origin": testOrigin, cookie },
      body: JSON.stringify({ displayName: "x".repeat(5000), bio: "b", locale: "xx", timezone: "Not/AZone" }),
    });
    const row = test.ctx.db.$client.query("SELECT display_name, bio, locale, timezone FROM user WHERE id = ?").get(id) as Record<string, unknown>;
    expect(row).toEqual({ display_name: null, bio: null, locale: null, timezone: null });
  });

  it("closes Better Auth's update-user route, so the name cannot skip the display name rule", async () => {
    const { cookie, id } = await createTestUser(test.ctx, { email: "first@example.com" });
    const response = await request(createApp(test.ctx), "/api/auth/update-user", { body: { name: "x".repeat(5000) }, cookie });
    expect(response.status).toBe(404);
    expect(test.ctx.db.$client.query("SELECT name FROM user WHERE id = ?").get(id)).toEqual({ name: "first" });
  });

  it("refuses a sign-up name outside the display name rule", async () => {
    await createTestUser(test.ctx, { email: "first@example.com" });
    const app = createApp(test.ctx);
    const signUp = (email: string, name: unknown) => request(app, "/api/auth/sign-up/email", { body: { email, password: testPassword, name } });
    expect((await signUp("long@example.com", "x".repeat(5000))).status).toBe(400);
    expect((await signUp("over@example.com", "x".repeat(51))).status).toBe(400);
    expect((await signUp("blank@example.com", "   ")).status).toBe(400);
    expect((await signUp("number@example.com", 42)).status).toBe(400);
    expect(test.ctx.db.$client.query("SELECT count(*) AS n FROM user").get()).toEqual({ n: 1 });
    expect((await signUp("ok@example.com", "x".repeat(50))).status).toBe(200);
  });

  it("does not let sign-up choose the profile picture", async () => {
    const { id } = await createTestUser(test.ctx, { email: "first@example.com" });
    const response = await request(createApp(test.ctx), "/api/auth/sign-up/email", {
      body: { email: "copycat@example.com", password: testPassword, name: "Copycat", image: `/api/v1/images/avatars/${id}?v=1` },
    });
    expect(response.status).toBe(400);
    expect(test.ctx.db.$client.query("SELECT count(*) AS n FROM user WHERE email = 'copycat@example.com'").get()).toEqual({ n: 0 });
  });

  it("refuses form-like posts to /api/v1 from a foreign origin", async () => {
    const { cookie } = await createTestUser(test.ctx, { email: "first@example.com" });
    const app = createApp(test.ctx);
    const post = (origin: string) =>
      app.request("/api/v1/setup", { method: "POST", headers: { "content-type": "text/plain", origin, cookie }, body: "{}" });
    expect((await post("https://evil.example.org")).status).toBe(403);
    expect((await post(testOrigin)).status).not.toBe(403);
  });

  it("refuses cookie-carrying requests from a foreign origin", async () => {
    const { cookie } = await createTestUser(test.ctx, { email: "first@example.com" });
    const app = createApp(test.ctx);
    const foreign = await app.request("/api/auth/sign-out", {
      method: "POST",
      headers: { "content-type": "application/json", "origin": "https://evil.example.org", cookie },
      body: "{}",
    });
    expect(foreign.status).toBe(403);
    expect((await request(app, "/api/v1/me", { cookie })).status).toBe(200);
  });
});
