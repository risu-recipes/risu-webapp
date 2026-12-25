import type { CliIo } from "./resetAdmin";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import process from "node:process";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { createApp } from "../app";
import { createContext } from "../createContext";
import { closeDatabase } from "../db/connection";
import { oauthClients, oauthGrants } from "../db/schema";
import { ensureDeletedUser } from "../lib/auth/account/deletedUser";
import { passwordLockout, takePasswordAttempt } from "../lib/auth/password/passwordLockout";
import { loadConfig } from "../lib/config/loadConfig";
import { createTestUser, request, testPassword } from "../test/authHelpers";
import { createTestContext } from "../test/createTestContext";
import { runResetAdmin } from "./resetAdmin";

let test: ReturnType<typeof createTestContext>;

beforeEach(() => {
  test = createTestContext();
});

afterEach(() => {
  test.cleanup();
});

function capture(stdin = "") {
  const out: string[] = [];
  const err: string[] = [];
  const io: CliIo = { out: (line) => out.push(line), err: (line) => err.push(line), readStdin: async () => stdin };
  return { io, out, err };
}

async function run(args: string[], stdin = "") {
  const captured = capture(stdin);
  const code = await runResetAdmin(args, test.ctx, captured.io);
  return { code, out: captured.out.join("\n"), err: captured.err.join("\n") };
}

const signIn = (email: string, password: string) =>
  request(createApp(test.ctx), "/api/auth/sign-in/email", { body: { email, password } });

const row = (sql: string, ...params: string[]) => test.ctx.db.$client.query(sql).get(...params) as Record<string, unknown>;

function lockOut(email: string) {
  for (let i = 0; i < passwordLockout.maxFailures; i++) {
    takePasswordAttempt(test.ctx.db, email);
  }
}

function turnOnTwoFactor(userId: string) {
  test.ctx.db.$client.run("INSERT INTO two_factor (id, secret, backup_codes, user_id) VALUES ('t', 's', 'b', ?)", [userId]);
  test.ctx.db.$client.run("UPDATE user SET two_factor_enabled = 1 WHERE id = ?", [userId]);
}

describe("reset-admin without arguments", () => {
  it("lists the admins with their state", async () => {
    const first = await createTestUser(test.ctx, { email: "a@example.com" });
    turnOnTwoFactor(first.id);
    await createTestUser(test.ctx, { email: "b@example.com", role: "admin", banned: true });
    await createTestUser(test.ctx, { email: "user@example.com" });
    const result = await run([]);
    expect(result.code).toBe(0);
    expect(result.out.split("\n")).toEqual(["a@example.com (2FA on)", "b@example.com (banned)"]);
  });

  it("says so when there is no admin", async () => {
    ensureDeletedUser(test.ctx.db);
    const result = await run([]);
    expect(result.code).toBe(0);
    expect(result.out).toContain("There is no admin");
    expect(result.out).toContain("--make-admin");
  });
});

describe("reset-admin <email>", () => {
  it("sets a random password shown once, turns off 2FA and signs the account out", async () => {
    const admin = await createTestUser(test.ctx, { email: "admin@example.com" });
    turnOnTwoFactor(admin.id);
    const result = await run(["Admin@Example.com"]);
    expect(result.code).toBe(0);
    const password = result.out.match(/New password \(shown once\): (\S+)/)?.[1];
    expect(password).toBeDefined();
    expect(password!.length).toBeGreaterThanOrEqual(16);

    expect((await signIn("admin@example.com", testPassword)).status).toBe(401);
    const response = await signIn("admin@example.com", password!);
    expect(response.status).toBe(200);
    expect(await response.json()).not.toHaveProperty("twoFactorRedirect");
    expect(row("SELECT two_factor_enabled AS on_ FROM user WHERE id = ?", admin.id)).toEqual({ on_: 0 });
    expect(row("SELECT count(*) AS n FROM two_factor WHERE user_id = ?", admin.id)).toEqual({ n: 0 });
    // The session from before is gone; only the one from the sign-in above is left
    expect((await request(createApp(test.ctx), "/api/v1/me", { cookie: admin.cookie })).status).toBe(401);
  });

  it("disconnects the AIs connected to the account, which may have been taken over", async () => {
    const admin = await createTestUser(test.ctx, { email: "admin@example.com" });
    test.ctx.db.insert(oauthClients).values({ id: "c1", name: "Claude", redirectUris: ["https://claude.ai/cb"] }).run();
    test.ctx.db.insert(oauthGrants).values({ userId: admin.id, clientId: "c1", scopes: ["admin:read"], accessTokenHash: "a", accessTokenExpiresAt: new Date(Date.now() + 60_000), refreshTokenHash: "r", redirectUri: "https://claude.ai/cb" }).run();
    const result = await run(["admin@example.com"]);
    expect(result.out).toContain("connected AIs disconnected");
    expect(row("SELECT count(*) AS n FROM oauth_grants WHERE user_id = ?", admin.id)).toEqual({ n: 0 });
  });

  it("takes the password from standard input", async () => {
    await createTestUser(test.ctx, { email: "admin@example.com" });
    const result = await run(["admin@example.com", "--password-stdin"], "my own new password\n");
    expect(result.code).toBe(0);
    expect(result.out).not.toContain("my own new password");
    expect((await signIn("admin@example.com", "my own new password")).status).toBe(200);
  });

  it("lifts the password lockout, so the new password works right away", async () => {
    await createTestUser(test.ctx, { email: "admin@example.com" });
    lockOut("admin@example.com");
    expect((await signIn("admin@example.com", testPassword)).status).toBe(429);
    expect((await run(["admin@example.com", "--password-stdin"], "my own new password\n")).code).toBe(0);
    expect((await signIn("admin@example.com", "my own new password")).status).toBe(200);
  });

  it("refuses a password from standard input that is too short and changes nothing", async () => {
    await createTestUser(test.ctx, { email: "admin@example.com" });
    const result = await run(["admin@example.com", "--password-stdin"], "short\n");
    expect(result.code).toBe(1);
    expect(result.err).toContain("8 to 128");
    expect((await signIn("admin@example.com", testPassword)).status).toBe(200);
  });

  it("gives an account without a password one", async () => {
    const user = await createTestUser(test.ctx, { email: "sso@example.com" });
    test.ctx.db.$client.run("DELETE FROM account WHERE user_id = ?", [user.id]);
    const result = await run(["sso@example.com", "--password-stdin"], "a fresh password\n");
    expect(result.code).toBe(0);
    expect((await signIn("sso@example.com", "a fresh password")).status).toBe(200);
  });

  it("points out a ban, with the --make-admin way out for a banned admin", async () => {
    await createTestUser(test.ctx, { email: "admin@example.com" });
    await createTestUser(test.ctx, { email: "banned@example.com", role: "admin", banned: true });
    const result = await run(["banned@example.com"]);
    expect(result.err).toContain("--make-admin banned@example.com");
  });

  it("does not suggest --make-admin for a banned regular user, which would promote them", async () => {
    await createTestUser(test.ctx, { email: "admin@example.com" });
    await createTestUser(test.ctx, { email: "banned@example.com", banned: true });
    const result = await run(["banned@example.com"]);
    expect(result.err).toContain("banned@example.com is banned");
    expect(result.err).not.toContain("--make-admin");
  });

  it("warns that the password is useless while password login is off", async () => {
    await createTestUser(test.ctx, { email: "admin@example.com" });
    const ctx = { ...test.ctx, config: { ...test.ctx.config, auth: { ...test.ctx.config.auth, password_login: false } } };
    const captured = capture();
    expect(await runResetAdmin(["admin@example.com"], ctx, captured.io)).toBe(0);
    expect(captured.err.join("\n")).toContain("password_login is off");
  });

  it("fails for an unknown email, and never finds the placeholder for deleted users", async () => {
    await createTestUser(test.ctx);
    ensureDeletedUser(test.ctx.db);
    expect(await run(["nobody@example.com"])).toMatchObject({ code: 1, err: expect.stringContaining("No account") });
    expect((await run(["deleted-user@invalid"])).code).toBe(1);
  });
});

describe("reset-admin <email> --disable-2fa-only", () => {
  it("turns off 2FA and keeps the password and the sessions", async () => {
    const admin = await createTestUser(test.ctx, { email: "admin@example.com" });
    turnOnTwoFactor(admin.id);
    const result = await run(["admin@example.com", "--disable-2fa-only"]);
    expect(result.code).toBe(0);
    expect(row("SELECT count(*) AS n FROM two_factor WHERE user_id = ?", admin.id)).toEqual({ n: 0 });
    expect((await signIn("admin@example.com", testPassword)).status).toBe(200);
    expect((await request(createApp(test.ctx), "/api/v1/me", { cookie: admin.cookie })).status).toBe(200);
  });
});

describe("reset-admin in the admin log", () => {
  const adminEntries = () => test.logs.filter((entry) => entry.area === "admin").map((entry) => entry.fields);

  it("records each change with its target, and nothing for a plain listing", async () => {
    const admin = await createTestUser(test.ctx, { email: "admin@example.com" });
    expect((await run([])).code).toBe(0);
    expect(adminEntries()).toEqual([]);
    await run(["admin@example.com", "--disable-2fa-only"]);
    await run(["admin@example.com"]);
    await run(["--make-admin", "admin@example.com"]);
    expect(adminEntries()).toEqual([
      { targetId: admin.id, action: "disable_2fa" },
      { targetId: admin.id, action: "reset_password" },
      { targetId: admin.id, action: "make_admin" },
    ]);
  });
});

describe("reset-admin --make-admin <email>", () => {
  it("promotes an account and lifts its ban, also when no admin is left", async () => {
    await createTestUser(test.ctx, { email: "admin@example.com", banned: true });
    const user = await createTestUser(test.ctx, { email: "user@example.com", role: "user", banned: true });
    test.ctx.db.$client.run("UPDATE user SET role = 'user', banned = 1, ban_reason = 'spam' WHERE email = 'admin@example.com'");
    const result = await run(["--make-admin", "user@example.com"]);
    expect(result.code).toBe(0);
    expect(row("SELECT role, banned, ban_reason FROM user WHERE id = ?", user.id)).toEqual({ role: "admin", banned: 0, ban_reason: null });
    expect((await signIn("user@example.com", testPassword)).status).toBe(200);
  });

  it("lifts the password lockout", async () => {
    await createTestUser(test.ctx, { email: "admin@example.com" });
    lockOut("admin@example.com");
    expect((await run(["--make-admin", "admin@example.com"])).code).toBe(0);
    expect((await signIn("admin@example.com", testPassword)).status).toBe(200);
  });
});

describe("reset-admin usage", () => {
  it.each([
    [["--nope"]],
    [["a@example.com", "b@example.com"]],
    [["--make-admin"]],
    [["--password-stdin"]],
    [["a@example.com", "--password-stdin", "--disable-2fa-only"]],
    [["--make-admin", "a@example.com", "--password-stdin"]],
  ])("rejects %p with the usage text", async (args) => {
    const result = await run(args);
    expect(result.code).toBe(2);
    expect(result.err).toContain("Usage:");
  });

  it("prints the usage for --help", async () => {
    const result = await run(["--help"]);
    expect(result).toMatchObject({ code: 0, out: expect.stringContaining("Usage:") });
  });
});

describe("opening the context for the command", () => {
  it("changes nothing while a restored backup waits to replace the database", () => {
    writeFileSync(`${test.ctx.config.storage.database_file}.restore`, "restored");
    const { exitCode, stderr } = Bun.spawnSync([process.execPath, join(import.meta.dirname, "resetAdmin.ts")], { env: { PATH: process.env.PATH, RISU_SERVER_PUBLIC_URL: "http://localhost", RISU_STORAGE_DATA_DIR: test.dataDir } });
    expect(stderr.toString()).toContain("Start the app once");
    expect(exitCode).toBe(1);
  });

  it("reports pending migrations without applying them", () => {
    const dataDir = mkdtempSync(join(tmpdir(), "risu-cli-"));
    try {
      const config = loadConfig({ RISU_SERVER_PUBLIC_URL: "https://recipes.example.com", RISU_STORAGE_DATA_DIR: dataDir });
      const { ctx, migration } = createContext(config, { migrate: false });
      try {
        expect(migration.pending).toBeGreaterThan(0);
        expect(ctx.db.$client.query("SELECT name FROM sqlite_master WHERE name = 'user'").get()).toBeNull();
      } finally {
        closeDatabase(ctx.db);
      }
    } finally {
      rmSync(dataDir, { recursive: true, force: true });
    }
  });

  it("reports none for an up-to-date database", () => {
    const dataDir = mkdtempSync(join(tmpdir(), "risu-cli-"));
    try {
      const config = loadConfig({ RISU_SERVER_PUBLIC_URL: "https://recipes.example.com", RISU_STORAGE_DATA_DIR: dataDir });
      closeDatabase(createContext(config).ctx.db);
      const { ctx, migration } = createContext(config, { migrate: false });
      closeDatabase(ctx.db);
      expect(migration.pending).toBe(0);
    } finally {
      rmSync(dataDir, { recursive: true, force: true });
    }
  });
});
