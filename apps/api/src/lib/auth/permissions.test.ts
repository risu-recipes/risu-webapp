import type { AppEnv } from "./types";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { Hono } from "hono";
import { createApp } from "../../app";
import { createTestUser, jsonOf, request, testPassword } from "../../test/authHelpers";
import { createTestContext } from "../../test/createTestContext";
import { createErrorHandler } from "../http/errors";
import { consoleLogger } from "../logging/logger";
import { isBanned, requireAdmin, requireUser } from "./permissions";
import { loadSession } from "./sessionMiddleware";

let test: ReturnType<typeof createTestContext>;

beforeEach(() => {
  test = createTestContext();
});

afterEach(() => {
  test.cleanup();
});

function guardedApp() {
  const app = new Hono<AppEnv>();
  app.use(loadSession(test.ctx));
  app.get("/open", (c) => c.json({ user: c.get("user")?.id ?? null }));
  app.get("/user", requireUser, (c) => c.json({ ok: true }));
  app.get("/admin", requireAdmin, (c) => c.json({ ok: true }));
  app.onError(createErrorHandler(consoleLogger));
  return app;
}

describe("isBanned", () => {
  const future = new Date(Date.now() + 60_000);
  const past = new Date(Date.now() - 60_000);

  it("is false for users that are not banned", () => {
    expect(isBanned({ banned: false, banExpires: null })).toBe(false);
    expect(isBanned({ banned: null, banExpires: null })).toBe(false);
  });

  it("is true for a ban without an end or with one in the future", () => {
    expect(isBanned({ banned: true, banExpires: null })).toBe(true);
    expect(isBanned({ banned: true, banExpires: future })).toBe(true);
  });

  it("is false once the ban has expired", () => {
    expect(isBanned({ banned: true, banExpires: past })).toBe(false);
  });
});

describe("requireUser and requireAdmin", () => {
  it("lets visitors through open routes with no user", async () => {
    const response = await request(guardedApp(), "/open");
    expect(await jsonOf(response)).toEqual({ user: null });
  });

  it("answers 401 to visitors", async () => {
    const app = guardedApp();
    for (const path of ["/user", "/admin"]) {
      const response = await request(app, path);
      expect(response.status).toBe(401);
      expect((await jsonOf(response)).error).toBe("unauthorized");
    }
  });

  it("treats a garbage cookie as a visitor", async () => {
    expect((await request(guardedApp(), "/user", { cookie: "__Secure-better-auth.session_token=garbage" })).status).toBe(401);
  });

  it("lets signed-in users reach user routes but not admin routes", async () => {
    await createTestUser(test.ctx);
    const { cookie } = await createTestUser(test.ctx);
    const app = guardedApp();
    expect((await request(app, "/user", { cookie })).status).toBe(200);
    const admin = await request(app, "/admin", { cookie });
    expect(admin.status).toBe(403);
    expect((await jsonOf(admin)).error).toBe("forbidden");
  });

  it("lets admins reach everything", async () => {
    const { cookie } = await createTestUser(test.ctx, { role: "admin" });
    const app = guardedApp();
    expect((await request(app, "/user", { cookie })).status).toBe(200);
    expect((await request(app, "/admin", { cookie })).status).toBe(200);
  });

  it("answers 403 to banned users, admins included", async () => {
    await createTestUser(test.ctx);
    const user = await createTestUser(test.ctx, { banned: true });
    const admin = await createTestUser(test.ctx, { role: "admin", banned: true });
    const app = guardedApp();
    expect((await request(app, "/user", { cookie: user.cookie })).status).toBe(403);
    expect((await request(app, "/admin", { cookie: admin.cookie })).status).toBe(403);
  });

  it("lets users in again when the ban has expired", async () => {
    const { cookie } = await createTestUser(test.ctx, { banned: true, banExpires: new Date(Date.now() - 1000) });
    expect((await request(guardedApp(), "/user", { cookie })).status).toBe(200);
  });

  it("stops banned users from signing in", async () => {
    const { email } = await createTestUser(test.ctx, { banned: true });
    const response = await request(createApp(test.ctx), "/api/auth/sign-in/email", { body: { email, password: testPassword } });
    expect(response.status).toBe(403);
  });
});
