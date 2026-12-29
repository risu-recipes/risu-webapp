import type { Hono } from "hono";
import type { AppEnv } from "../lib/auth/types";
import type { TestContext } from "../test/createTestContext";
import { dateInZone } from "@risu/shared/calendarDate";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { createApp } from "../app";
import { cookieOf, createTestUser, jsonOf, request, requestWithKey, testPassword } from "../test/authHelpers";
import { createTestContext } from "../test/createTestContext";

const demoEmail = "demo@example.com";
const demoEnv = { RISU_DEMO_ENABLED: "true", RISU_DEMO_EMAIL: demoEmail, RISU_DEMO_PASSWORD: testPassword };
const writingMethods = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const allowed = ["POST /api/v1/recipes/batch/read", "POST /api/v1/meal-plan/rules/preview"];

let test: TestContext;
let app: Hono<AppEnv>;

function start(env: Record<string, string> = demoEnv) {
  test?.cleanup();
  test = createTestContext(env);
  app = createApp(test.ctx);
}

beforeEach(() => start());

afterEach(() => test.cleanup());

const signIn = (email: string, password: string, headers?: Record<string, string>) => request(app, "/api/auth/sign-in/email", { body: { email, password }, headers });

describe("demo mode", () => {
  it("refuses every writing route", async () => {
    const user = await createTestUser(test.ctx);
    const keys = new Set(
      app.routes
        .filter((route) => writingMethods.has(route.method))
        .map((route) => `${route.method} ${route.path.replace(/:\w+(?:\{[^}]*\})?/g, "x").replaceAll("*", "x")}`)
    );
    expect(keys.size).toBeGreaterThan(100);
    const open: string[] = [];
    for (const key of keys) {
      const [method, path] = key.split(" ");
      const response = await request(app, path, { method, body: {}, cookie: user.cookie });
      if (response.status !== 409) {
        open.push(key);
      }
    }
    expect(open.toSorted()).toEqual(allowed.toSorted());
  });

  it("answers in the shape of our API", async () => {
    const user = await createTestUser(test.ctx);
    const response = await request(app, "/api/v1/recipes", { body: { title: "Soup", language: "en" }, cookie: user.cookie });
    expect(response.status).toBe(409);
    expect(await jsonOf(response)).toEqual({ error: "demo_read_only", message: expect.any(String) });
  });

  it("answers in the shape of Better Auth", async () => {
    const user = await createTestUser(test.ctx);
    const response = await request(app, "/api/auth/change-password", { body: { currentPassword: testPassword, newPassword: "another password" }, cookie: user.cookie });
    expect(response.status).toBe(409);
    expect(await jsonOf(response)).toEqual({ code: "demo_read_only", message: expect.any(String) });
  });

  it("refuses admins, keys and odd addresses", async () => {
    const admin = await createTestUser(test.ctx, { role: "admin" });
    const statuses = [
      (await request(app, "/api/v1/admin/settings", { method: "PATCH", body: { publicContent: true }, cookie: admin.cookie })).status,
      (await requestWithKey(app, "risu_key", "/api/v1/recipes", { method: "POST", body: { title: "Soup", language: "en" } })).status,
      (await request(app, "/api/v1/recipes/", { body: { title: "Soup", language: "en" }, cookie: admin.cookie })).status,
      (await request(app, "/api/auth/sign-in/email/", { body: { email: admin.email, password: testPassword } })).status,
      (await request(app, "/nowhere", { method: "DELETE" })).status,
    ];
    expect(statuses).toEqual([409, 409, 409, 409, 409]);
  });

  it("lets people in and out and read", async () => {
    await createTestUser(test.ctx, { email: demoEmail });
    const signedIn = await signIn(demoEmail, testPassword);
    expect(signedIn.status).toBe(200);
    const cookie = cookieOf(signedIn);
    const today = dateInZone(new Date(), "UTC");
    expect((await request(app, "/api/v1/library", { cookie })).status).toBe(200);
    expect((await request(app, `/api/v1/meal-plan?from=${today}&to=${today}`, { cookie })).status).toBe(200);
    expect((await request(app, "/api/auth/sign-out", { method: "POST", cookie })).status).toBe(200);
  });

  it.each([["/api/v1/me/export"], ["/api/v1/me/export/check"]])("refuses the data export at %s", async (path) => {
    const user = await createTestUser(test.ctx);
    for (const method of ["GET", "HEAD"]) {
      expect((await request(app, path, { method, cookie: user.cookie })).status).toBe(409);
    }
  });

  it("tells the web app its login", async () => {
    expect((await jsonOf(await request(app, "/api/v1/instance"))).demo).toEqual({ email: demoEmail, password: testPassword });
    start({ ...demoEnv, RISU_DEMO_ENABLED: "false" });
    expect((await jsonOf(await request(app, "/api/v1/instance"))).demo).toBeNull();
  });

  it("changes nothing when off", async () => {
    start({});
    const user = await createTestUser(test.ctx);
    const response = await request(app, "/api/v1/recipes", { body: { title: "Soup", language: "en" }, cookie: user.cookie });
    expect(response.status).toBe(201);
  });

  it("shows each visitor only their own session", async () => {
    await createTestUser(test.ctx, { email: demoEmail });
    const first = cookieOf(await signIn(demoEmail, testPassword, { "user-agent": "First visitor" }));
    const second = cookieOf(await signIn(demoEmail, testPassword, { "user-agent": "Second visitor" }));
    const other = await jsonOf(await request(app, "/api/auth/get-session", { cookie: second }));
    const response = await request(app, "/api/auth/list-sessions", { cookie: first });
    const text = await response.text();
    expect(JSON.parse(text)).toEqual([expect.objectContaining({ userAgent: "First visitor" })]);
    expect(text).not.toContain("Second visitor");
    expect(text).not.toContain(other.session.token);
    expect((await request(app, "/api/auth/list-sessions")).status).toBe(401);
  });

  // Better Auth reads the address itself, so another spelling must not reach its own list
  it.each([["/api/auth/list-sessions/"], ["/api/auth//list-sessions"], ["/api/auth/list%2Dsessions"], ["/api/auth/list-sessions?all=1"]])("leaks no other session at %s", async (path) => {
    await createTestUser(test.ctx, { email: demoEmail });
    const first = cookieOf(await signIn(demoEmail, testPassword));
    await signIn(demoEmail, testPassword, { "user-agent": "Second visitor" });
    expect(await (await request(app, path, { cookie: first })).text()).not.toContain("Second visitor");
  });

  it("one visitor logging out leaves the others signed in", async () => {
    await createTestUser(test.ctx, { email: demoEmail });
    const first = cookieOf(await signIn(demoEmail, testPassword));
    const second = cookieOf(await signIn(demoEmail, testPassword));
    expect((await request(app, "/api/auth/sign-out", { method: "POST", cookie: first })).status).toBe(200);
    expect((await request(app, "/api/v1/me", { cookie: second })).status).toBe(200);
    expect((await request(app, "/api/v1/me", { cookie: first })).status).toBe(401);
  });

  it("wrong passwords do not lock the demo account", async () => {
    await createTestUser(test.ctx, { email: demoEmail });
    const other = await createTestUser(test.ctx);
    for (const email of [demoEmail.toUpperCase(), other.email]) {
      for (let attempt = 0; attempt < 11; attempt++) {
        await signIn(email, "wrong password");
      }
    }
    expect((await signIn(demoEmail, testPassword)).status).toBe(200);
    const locked = await signIn(other.email, testPassword);
    expect(locked.status).toBe(429);
    expect((await jsonOf(locked)).code).toBe("PASSWORD_LOCKED");
  });

  it("has no admin area, not even for an admin", async () => {
    const admin = await createTestUser(test.ctx, { role: "admin" });
    for (const path of ["/overview", "/users", "/logs", "/logs/download", "/backups", "/backups/scheduled.db", "/communities"]) {
      expect((await request(app, `/api/v1/admin${path}`, { cookie: admin.cookie })).status, path).toBe(404);
    }
  });

  it("has no live updates", async () => {
    const user = await createTestUser(test.ctx);
    expect((await request(app, "/api/v1/live", { cookie: user.cookie })).status).toBe(404);
  });
});
