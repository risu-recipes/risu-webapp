import type { LogRecord } from "../lib/logging/format";
import { afterEach, describe, expect, it } from "bun:test";
import { createApp } from "../app";
import { passwordLockout } from "../lib/auth/password/passwordLockout";
import { createTestUser, request, testPassword } from "../test/authHelpers";
import { createTestContext } from "../test/createTestContext";

let test: ReturnType<typeof createTestContext>;
let app: ReturnType<typeof createApp>;

function boot(env: Record<string, string> = {}) {
  test = createTestContext(env);
  app = createApp(test.ctx);
}

afterEach(() => {
  test.cleanup();
});

const signIn = (email: string, password: string) => request(app, "/api/auth/sign-in/email", { body: { email, password }, peerIp: "203.0.113.7" });
const entries = (area: string) => test.logs.filter((entry) => entry.area === area);
const messages = (records: LogRecord[]) => records.map((entry) => entry.message);

describe("sign-ins", () => {
  it("logs a sign-in with the user's id, username and the client address, never the email or the password", async () => {
    boot();
    const user = await createTestUser(test.ctx);
    test.logs.length = 0;
    expect((await signIn(user.email, testPassword)).status).toBe(200);
    expect(entries("auth")).toEqual([expect.objectContaining({ level: "info", message: "Signed in", fields: { userId: user.id, username: user.username, method: "password", ip: "203.0.113.7" } })]);
    expect(JSON.stringify(test.logs)).not.toContain(user.email);
    expect(JSON.stringify(test.logs)).not.toContain(testPassword);
  });

  it("logs a wrong password as a warning naming the account, and an unknown address without naming it", async () => {
    boot();
    const user = await createTestUser(test.ctx);
    test.logs.length = 0;
    await signIn(user.email, "wrong password 1");
    await signIn("nobody@example.com", "wrong password 2");
    const failed = entries("auth");
    expect(failed.map((entry) => [entry.level, entry.message])).toEqual([
      ["warn", "Sign-in failed: wrong email or password"],
      ["warn", "Sign-in failed: wrong email or password"],
    ]);
    expect(failed[0]!.fields).toMatchObject({ userId: user.id, username: user.username, knownAccount: true });
    expect(failed[1]!.fields).toEqual({ knownAccount: false, ip: "203.0.113.7" });
    const text = JSON.stringify(test.logs);
    expect(text).not.toMatch(/wrong password|nobody@example\.com/);
  });

  it("logs the lockout once and every refused attempt after it", async () => {
    boot();
    const user = await createTestUser(test.ctx);
    test.logs.length = 0;
    for (let attempt = 0; attempt < passwordLockout.maxFailures; attempt++) {
      await signIn(user.email, `guess ${attempt}`);
    }
    expect((await signIn(user.email, testPassword)).status).toBe(429);
    const locked = entries("auth").filter((entry) => entry.message.startsWith("Password"));
    expect(messages(locked)).toEqual(["Password checks locked after too many wrong passwords", "Password check refused: too many wrong passwords"]);
    expect(locked[0]!.fields).toMatchObject({ userId: user.id, failures: passwordLockout.maxFailures, lockedMinutes: 15 });
    expect(JSON.stringify(test.logs)).not.toContain("guess");
  });

  it("logs a refused sign-in of a suspended account", async () => {
    boot();
    const user = await createTestUser(test.ctx, { banned: true });
    test.logs.length = 0;
    expect((await signIn(user.email, testPassword)).status).toBe(403);
    expect(entries("auth")).toEqual([expect.objectContaining({ level: "info", message: "Sign-in refused: the account is suspended", fields: expect.objectContaining({ userId: user.id }) })]);
  });

  it("writes nothing below the configured level", async () => {
    boot({ RISU_SERVER_LOG_LEVEL: "warn" });
    const user = await createTestUser(test.ctx);
    await signIn(user.email, testPassword);
    await signIn(user.email, "wrong");
    expect(messages(entries("auth"))).toEqual(["Sign-in failed: wrong email or password"]);
  });
});

describe("admin actions", () => {
  it("logs each change with the admin, the route and the id, and no reads", async () => {
    boot();
    const admin = await createTestUser(test.ctx, { role: "admin" });
    const user = await createTestUser(test.ctx);
    test.logs.length = 0;
    await request(app, "/api/v1/admin/users", { cookie: admin.cookie });
    const ban = await request(app, `/api/v1/admin/users/${user.id}/ban`, { method: "POST", body: { reason: "Spam" }, cookie: admin.cookie });
    expect(ban.status).toBe(200);
    expect(entries("admin")).toEqual([
      expect.objectContaining({
        level: "info",
        message: "Admin action: POST /api/v1/admin/users/:id/ban",
        fields: { actorId: admin.id, via: "session", targetId: user.id, status: 200 },
      }),
    ]);
  });

  it("logs nothing for a refused request", async () => {
    boot();
    // The first account of an instance is always an admin
    await createTestUser(test.ctx, { role: "admin" });
    const user = await createTestUser(test.ctx);
    const other = await createTestUser(test.ctx);
    test.logs.length = 0;
    expect((await request(app, `/api/v1/admin/users/${other.id}/ban`, { method: "POST", body: {}, cookie: user.cookie })).status).toBe(403);
    expect(entries("admin")).toEqual([]);
  });
});

describe("backups", () => {
  it("logs a backup made, downloaded and deleted", async () => {
    boot();
    const admin = await createTestUser(test.ctx, { role: "admin" });
    const created = await request(app, "/api/v1/admin/backups", { method: "POST", cookie: admin.cookie });
    const { backup } = (await created.json()) as { backup: { name: string } };
    await (await request(app, `/api/v1/admin/backups/${backup.name}`, { cookie: admin.cookie })).arrayBuffer();
    await request(app, `/api/v1/admin/backups/${backup.name}`, { method: "DELETE", cookie: admin.cookie });
    expect(messages(entries("backups"))).toEqual(["Backup created", "Backup downloaded", "Backup deleted"]);
    expect(entries("backups")[0]!.fields).toMatchObject({ name: backup.name, sizeBytes: expect.any(Number) });
    expect(entries("backups")[1]!.fields).toMatchObject({ userId: admin.id });
  });
});

describe("debug level", () => {
  it("logs one line per request with the route pattern instead of the path", async () => {
    boot({ RISU_SERVER_LOG_LEVEL: "debug" });
    await request(app, "/api/v1/shared/some-secret-token");
    const lines = entries("http");
    expect(lines.at(-1)).toMatchObject({ level: "debug", message: "GET /api/v1/shared/:token", fields: { status: 404 } });
    expect(JSON.stringify(lines)).not.toContain("some-secret-token");
  });
});
