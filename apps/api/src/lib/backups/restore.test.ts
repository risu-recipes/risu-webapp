import { chmodSync, copyFileSync, existsSync, lstatSync, readdirSync, readFileSync, statSync, symlinkSync, truncateSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Database } from "bun:sqlite";
import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";
import { eq } from "drizzle-orm";
import { closeDatabase, openDatabase } from "../../db/connection";
import * as migrate from "../../db/migrate";
import { instanceSettings, logEntries, oauthClients, oauthGrants, oauthRequests, session, user, verification, webhookDeliveries, webhooks } from "../../db/schema";
import { createTestUser } from "../../test/authHelpers";
import { createTestContext } from "../../test/createTestContext";
import { pretendFreeSpace } from "../../test/diskSpace";
import { readStored } from "../instance/storedValue";
import { backupDirOf, createBackup, isBackupRunning, listBackups } from "./backups";
import { readBackupSettings, scheduleStartedAt, startScheduleAt, updateBackupSettings } from "./backupSettings";
import { applyPendingRestore, restoreBackup } from "./restore";

let test: ReturnType<typeof createTestContext>;
let databaseFile: string;

beforeEach(() => {
  test = createTestContext();
  databaseFile = test.ctx.config.storage.database_file;
});

afterEach(() => {
  test.cleanup();
});

const pending = () => `${databaseFile}.restore`;
/** What a restore leaves next to the database */
const leftovers = () => readdirSync(test.dataDir).filter((name) => name.includes(".restore"));

const backupFile = (name: string) => join(backupDirOf(test.ctx.config), name);

/** The whole restore, as the server does it before it restarts */
async function restore(name: string, actorId: string): Promise<void> {
  (await restoreBackup(test.ctx, name, actorId)).finish();
}

/** Changes a backup file by hand */
function edit(name: string, sql: string): void {
  const file = new Database(backupFile(name));
  file.run(sql);
  file.close();
}

/** Damages a page nothing reads while the backup is migrated and completed, so only a check of the whole file finds it */
function breakPage(name: string): void {
  const file = new Database(backupFile(name));
  const { rootpage } = file.query("SELECT rootpage FROM sqlite_master WHERE type = 'index' AND tbl_name = 'share_links' LIMIT 1").get() as { rootpage: number };
  const { page_size: size } = file.query("PRAGMA page_size").get() as { page_size: number };
  file.close();
  const bytes = readFileSync(backupFile(name));
  bytes.fill(0xFF, (rootpage - 1) * size, rootpage * size);
  writeFileSync(backupFile(name), bytes);
}

async function restored<T>(read: (db: ReturnType<typeof openDatabase>) => T): Promise<T> {
  const db = openDatabase(pending());
  try {
    return read(db);
  } finally {
    closeDatabase(db);
  }
}

describe("restoreBackup", () => {
  it("leaves the backup ready for the next start, without its sessions, and copies the current state", async () => {
    const admin = await createTestUser(test.ctx, { role: "admin" });
    const { name } = await createBackup(test.ctx);
    const later = await createTestUser(test.ctx);

    const { backup: chosen, finish } = await restoreBackup(test.ctx, name, admin.id);
    expect(chosen.name).toBe(name);
    // Written while the last requests end: part of the copy
    const last = await createTestUser(test.ctx);
    expect(leftovers()).toEqual(["risu.db.restore.tmp"]);
    finish();

    const current = listBackups(test.ctx).find((backup) => backup.kind === "restore")!;
    const copy = new Database(backupFile(current.name), { readonly: true });
    expect(copy.query("SELECT id FROM user WHERE id = ?").all(last.id)).toHaveLength(1);
    copy.close();
    expect(listBackups(test.ctx).map((backup) => backup.kind).toSorted()).toEqual(["manual", "restore"]);
    expect(leftovers()).toEqual(["risu.db.restore"]);
    // The running server still has everything
    expect(test.ctx.db.select().from(user).where(eq(user.id, later.id)).get()).toBeDefined();
    await restored((db) => {
      expect(db.select({ id: user.id }).from(user).where(eq(user.id, admin.id)).all()).toHaveLength(1);
      expect(db.select().from(user).where(eq(user.id, later.id)).all()).toEqual([]);
      expect(db.select().from(session).all()).toEqual([]);
      expect(Date.parse(readStored({ db }, "restoredAt") as string)).toBeGreaterThan(0);
      expect(db.select().from(logEntries).all().at(-1)).toMatchObject({ area: "backups", message: "Backup restored", fields: { name, actorId: admin.id, stateBefore: current.name } });
    });
    // The backup itself stays as it was
    const backup = new Database(backupFile(name), { readonly: true });
    expect(backup.query("SELECT 1 FROM session").all()).not.toEqual([]);
    backup.close();
  });

  it("brings back no reset link, no half-done sign-in and no AI that was disconnected since", async () => {
    const admin = await createTestUser(test.ctx, { role: "admin" });
    const at = new Date();
    const { db } = test.ctx;
    db.insert(verification).values({ id: "v", identifier: "reset-password:x", value: admin.id, expiresAt: at, createdAt: at, updatedAt: at }).run();
    db.insert(oauthClients).values({ id: "ai", name: "AI", redirectUris: [] }).run();
    db.insert(oauthRequests).values({ id: "r", clientId: "ai", redirectUri: "https://example.com", codeChallenge: "c", expiresAt: at }).run();
    db.insert(oauthGrants).values({ userId: admin.id, clientId: "ai", scopes: [], accessTokenHash: "a", accessTokenExpiresAt: at, refreshTokenHash: "r", redirectUri: "https://example.com" }).run();
    const { name } = await createBackup(test.ctx);
    db.delete(verification).run();
    db.delete(oauthGrants).run();
    await restore(name, admin.id);
    await restored((then) => {
      for (const table of [verification, oauthRequests, oauthGrants]) {
        expect(then.select().from(table).all()).toEqual([]);
      }
    });
  });

  it("keeps the backup settings of now, so no newer backup is deleted", async () => {
    const admin = await createTestUser(test.ctx, { role: "admin" });
    updateBackupSettings(test.ctx, { scheduledKeep: 2, scheduled: false }, admin.id);
    const { name } = await createBackup(test.ctx);
    updateBackupSettings(test.ctx, { scheduledKeep: 30, scheduled: true }, admin.id);
    const at = new Date("2026-12-24T03:00:00Z");
    startScheduleAt(test.ctx, at);
    await restore(name, admin.id);
    await restored((db) => {
      expect(readBackupSettings({ db, config: test.ctx.config })).toMatchObject({ scheduledKeep: 30, scheduled: true });
      expect(scheduleStartedAt({ db })).toEqual(at);
    });
  });

  it("goes back to the settings of the config when nobody changed them since", async () => {
    const admin = await createTestUser(test.ctx, { role: "admin" });
    const { name } = await createBackup(test.ctx);
    edit(name, "INSERT INTO instance_settings (key, value) VALUES ('backupsDueAfter', '\"2020-01-01T00:00:00.000Z\"')");
    await restore(name, admin.id);
    expect(await restored((db) => scheduleStartedAt({ db }))).toBeNull();
  });

  it.each([0o644, 0o444])("takes a backup with the mode %o, and keeps the database to itself", async (mode) => {
    const admin = await createTestUser(test.ctx, { role: "admin" });
    const { name } = await createBackup(test.ctx);
    chmodSync(backupFile(name), mode);
    await restore(name, admin.id);
    expect(statSync(pending()).mode & 0o777).toBe(0o600);
  });

  it("accepts an admin whose suspension is over", async () => {
    const admin = await createTestUser(test.ctx, { role: "admin" });
    const { name } = await createBackup(test.ctx);
    edit(name, "UPDATE user SET banned = 1, ban_expires = 1000");
    await restore(name, admin.id);
    expect(leftovers()).toEqual(["risu.db.restore"]);
  });

  it("keeps the current database when its state cannot be copied", async () => {
    const admin = await createTestUser(test.ctx, { role: "admin" });
    const { finish } = await restoreBackup(test.ctx, (await createBackup(test.ctx)).name, admin.id);
    const space = pretendFreeSpace(100);
    try {
      finish();
    } finally {
      space.mockRestore();
    }
    expect(leftovers()).toEqual([]);
    expect(test.logs.find((entry) => entry.level === "error")?.message).toBe("Backup not restored: the current state could not be copied");
  });

  it("lets nothing else back up once it is ready, but does after a refused one", async () => {
    const admin = await createTestUser(test.ctx, { role: "admin" });
    const { name } = await createBackup(test.ctx);
    await expect(restoreBackup(test.ctx, "backup-missing.db", admin.id)).rejects.toMatchObject({ status: 404 });
    expect(isBackupRunning(test.ctx)).toBe(false);
    await restoreBackup(test.ctx, name, admin.id);
    await expect(createBackup(test.ctx)).rejects.toMatchObject({ status: 409 });
    await expect(restoreBackup(test.ctx, name, admin.id)).rejects.toMatchObject({ status: 409 });
  });

  it("drops the webhook deliveries that waited then", async () => {
    const admin = await createTestUser(test.ctx, { role: "admin" });
    const at = new Date();
    test.ctx.db.insert(webhooks).values({ id: "w", userId: admin.id, url: "https://example.com", events: [], secret: "s" }).run();
    test.ctx.db.insert(webhookDeliveries).values((["pending", "success"] as const).map((status) => ({ webhookId: "w", event: "ping" as const, payload: "{}", status, nextAttemptAt: at }))).run();
    await restore((await createBackup(test.ctx)).name, admin.id);
    expect(await restored((db) => db.select({ status: webhookDeliveries.status }).from(webhookDeliveries).all())).toEqual([{ status: "success" }]);
  });

  it.each([
    ["a file that is no database", "backup_unreadable", (name: string) => writeFileSync(backupFile(name), "not a database at all")],
    ["an empty file", "backup_unreadable", (name: string) => writeFileSync(backupFile(name), "")],
    ["a file that is cut off", "backup_unreadable", (name: string) => truncateSync(backupFile(name), 40_000)],
    ["one with a broken page", "backup_unreadable", (name: string) => breakPage(name)],
    ["one with settings the server cannot start with", "backup_unreadable", (name: string) => edit(name, "INSERT OR REPLACE INTO instance_settings (key, value) VALUES ('registration', '\"whatever\"')")],
    ["a database of something else", "backup_unreadable", (name: string) => edit(name, "DROP TABLE __drizzle_migrations")],
    ["one a newer version made", "backup_newer", (name: string) => edit(name, "INSERT INTO __drizzle_migrations (hash, created_at) VALUES ('x', 99999999999999)")],
    ["one without an admin", "backup_without_admin", (name: string) => edit(name, "UPDATE user SET role = 'user'")],
    ["one whose only admin is suspended", "backup_without_admin", (name: string) => edit(name, "UPDATE user SET banned = 1")],
  ] as const)("refuses %s and changes nothing", async (_, code, damage) => {
    const admin = await createTestUser(test.ctx, { role: "admin" });
    const { name } = await createBackup(test.ctx);
    damage(name);
    await expect(restoreBackup(test.ctx, name, admin.id)).rejects.toMatchObject({ status: 422, code });
    expect(leftovers()).toEqual([]);
    expect(listBackups(test.ctx).map((backup) => backup.kind)).toEqual(["manual"]);
    expect(test.logs.filter((entry) => entry.level === "warn").map((entry) => entry.message)).toEqual(["Backup not restored"]);
  });

  it.each([
    ["SQLITE_FULL", { status: 507, code: "storage_full" }],
    ["SQLITE_IOERR_WRITE", { cause: { code: "SQLITE_IOERR_WRITE" } }],
  ])("does not call a backup damaged when a migration fails with %s, which Drizzle wraps", async (code, answer) => {
    const admin = await createTestUser(test.ctx, { role: "admin" });
    const { name } = await createBackup(test.ctx);
    const migrating = spyOn(migrate, "runMigrations").mockImplementation(() => {
      throw new Error("Failed to run the query", { cause: Object.assign(new Error("disk"), { code }) });
    });
    try {
      await expect(restoreBackup(test.ctx, name, admin.id)).rejects.toMatchObject(answer);
    } finally {
      migrating.mockRestore();
    }
    expect(leftovers()).toEqual([]);
  });

  it("refuses while the disk is nearly full, and names that are no backup", async () => {
    const { name } = await createBackup(test.ctx);
    const space = pretendFreeSpace(100);
    try {
      await expect(restoreBackup(test.ctx, name, "admin")).rejects.toMatchObject({ status: 507, code: "storage_full" });
    } finally {
      space.mockRestore();
    }
    await expect(restoreBackup(test.ctx, "../risu.db", "admin")).rejects.toMatchObject({ status: 404 });
  });

  it("does not run next to a backup", async () => {
    const { name } = await createBackup(test.ctx);
    let release = () => {};
    const running = createBackup(test.ctx, { pause: () => new Promise<void>((resolve) => (release = resolve)) });
    await expect(restoreBackup(test.ctx, name, "admin")).rejects.toMatchObject({ status: 409 });
    release();
    await running;
  });
});

describe("applyPendingRestore", () => {
  const nameIn = (file: string) => {
    const db = openDatabase(file);
    try {
      return db.select().from(instanceSettings).where(eq(instanceSettings.key, "instanceName")).get()?.value;
    } finally {
      closeDatabase(db);
    }
  };

  it("does nothing without one, and clears away what a restore that was cut off left", () => {
    writeFileSync(`${databaseFile}.restore.tmp`, "half");
    expect(applyPendingRestore(databaseFile)).toBe(false);
    expect(leftovers()).toEqual([]);
    expect(existsSync(databaseFile)).toBe(true);
  });

  it("replaces the database, also one that left its journal behind", async () => {
    const admin = await createTestUser(test.ctx, { role: "admin" });
    const { name } = await createBackup(test.ctx);
    const target = join(test.dataDir, "other.db");
    test.ctx.db.update(instanceSettings).set({ value: "\"Later\"" }).where(eq(instanceSettings.key, "instanceName")).run();
    await restore(name, admin.id);
    // The files of a server that was killed: the open database here has its changes in the journal
    copyFileSync(databaseFile, target);
    copyFileSync(`${databaseFile}-wal`, `${target}-wal`);
    copyFileSync(pending(), `${target}.restore`);

    expect(applyPendingRestore(target)).toBe(true);
    expect(nameIn(target)).not.toBe("\"Later\"");
    expect(existsSync(`${target}.restore`)).toBe(false);
    expect(applyPendingRestore(target)).toBe(false);
  });

  it("replaces the file a link points to, not the link", async () => {
    const elsewhere = join(test.dataDir, "elsewhere.db");
    const link = join(test.dataDir, "link.db");
    writeFileSync(elsewhere, "old");
    symlinkSync(elsewhere, link);
    writeFileSync(`${elsewhere}.restore`, "new");
    expect(applyPendingRestore(link)).toBe(true);
    expect(lstatSync(link).isSymbolicLink()).toBe(true);
    expect(readFileSync(elsewhere, "utf8")).toBe("new");
  });

  it("goes on after it was cut off with the journals gone", () => {
    const file = join(test.dataDir, "cut.db");
    writeFileSync(file, "old");
    writeFileSync(`${file}.restore`, "new");
    expect(applyPendingRestore(file)).toBe(true);
    expect(readFileSync(file, "utf8")).toBe("new");
    expect(leftovers()).toEqual([]);
  });
});
