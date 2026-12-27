import type { Backup } from "@risu/shared/backup";
import type { ServiceCtx } from "../../context";
import type { Db } from "../../db/connection";
import { chmodSync, existsSync, realpathSync, renameSync, rmSync } from "node:fs";
import { copyFile } from "node:fs/promises";
import { dirname } from "node:path";
import { and, eq } from "drizzle-orm";
import { closeDatabase, openDatabase } from "../../db/connection";
import { databaseSize } from "../../db/copyDatabase";
import { DatabaseRefusedError, isAppDatabase, runMigrations } from "../../db/migrate";
import { logEntries, oauthGrants, oauthRequests, session, user, verification, webhookDeliveries } from "../../db/schema";
import { notBannedNow } from "../auth/permissions";
import { CodedHttpException } from "../http/errors";
import { completeDatabase } from "../instance/completeDatabase";
import { writeStored } from "../instance/storedValue";
import { assertRoomFor } from "../storage/freeSpace";
import { appVersion } from "../version";
import { backupDirOf, backupPath, whileAlone, writeBackup } from "./backups";
import { copyBackupSettings } from "./backupSettings";
import { backupFileName } from "./fileName";

/** Resolves a symlinked database, so the link stays */
const realFile = (databaseFile: string) => (existsSync(databaseFile) ? realpathSync(databaseFile) : databaseFile);
/** The restored database, which the next start puts in place of the current one */
const pendingFile = (databaseFile: string) => `${realFile(databaseFile)}.restore`;
/** Draft name no start looks at */
const draftFile = (databaseFile: string) => `${realFile(databaseFile)}.restore.tmp`;

export const isRestorePending = (databaseFile: string): boolean => existsSync(pendingFile(databaseFile));

/** SQLite would apply these journals to another database */
function removeJournals(file: string): void {
  rmSync(`${file}-wal`, { force: true });
  rmSync(`${file}-shm`, { force: true });
}

function removeDatabase(file: string): void {
  rmSync(file, { force: true });
  removeJournals(file);
}

/** What must not come back with the older database */
function dropPassing(db: Db): void {
  // Keeping these would revive ended sessions, used reset links and removed trusted devices
  db.delete(session).run();
  db.delete(verification).run();
  // Keeping these would reconnect AIs that were disconnected since; the others hold newer tokens anyway
  db.delete(oauthRequests).run();
  db.delete(oauthGrants).run();
  // Deliveries that were pending in the backup were sent long ago
  db.delete(webhookDeliveries).where(eq(webhookDeliveries.status, "pending")).run();
}

/** Everything that can fail happens here, while the server still runs. Throws on failure */
function prepare(ctx: ServiceCtx, db: Db, now: Date, entry: { name: string; actorId: string; stateBefore: string }): void {
  const [check] = db.$client.query("PRAGMA quick_check(1)").values();
  if (check?.[0] !== "ok") {
    throw new Error(`quick_check: ${String(check?.[0])}`);
  }
  if (!isAppDatabase(db)) {
    throw new Error("Not a database of the app");
  }
  // The backup itself is the copy from before
  runMigrations(db, { backupDir: backupDirOf(ctx.config), keepBackups: 0 });
  completeDatabase({ db, config: ctx.config });
  if (!db.select({ id: user.id }).from(user).where(and(eq(user.role, "admin"), notBannedNow())).get()) {
    throw new CodedHttpException(422, "backup_without_admin", "The backup has no admin who could sign in");
  }
  dropPassing(db);
  // Keep current settings: a lower retention would delete newer backups
  copyBackupSettings(ctx, { db });
  writeStored({ db }, "appVersion", appVersion);
  // Tells open apps their state is stale (live hello)
  writeStored({ db }, "restoredAt", now.toISOString());
  // The log rolls back too, so record the restore
  db.insert(logEntries).values({ time: new Date(), level: "info", area: "backups", message: "Backup restored", fields: entry }).run();
  // All into one file for the rename; fails if a journal would remain
  if (db.$client.query("PRAGMA journal_mode = DELETE").values()[0]?.[0] !== "delete") {
    throw new Error("The restored database could not be closed");
  }
}

/** SQLite or fs code; Drizzle wraps migration errors without one */
function codeOf(error: unknown): string {
  for (let current = error; current instanceof Error; current = current.cause) {
    if ("code" in current && typeof current.code === "string") {
      return current.code;
    }
  }
  return "";
}

/** Only blame the backup when it is at fault, or a good one gets deleted */
function restoreError(error: unknown): unknown {
  if (error instanceof DatabaseRefusedError && error.reason === "newer") {
    return new CodedHttpException(422, "backup_newer", "The backup was made by a newer version of the app");
  }
  const code = codeOf(error);
  if (/^(?:SQLITE_FULL|ENOSPC|EDQUOT)$/.test(code)) {
    return new CodedHttpException(507, "storage_full", "There is not enough free space left on the server");
  }
  if (code === "ENOENT") {
    return new CodedHttpException(404, "not_found", "Backup not found");
  }
  // The disk, not the backup
  const isOurs = error instanceof CodedHttpException || /^(?:E[A-Z]+|SQLITE_(?:IOERR|READONLY|CANTOPEN|BUSY|NOMEM).*)$/.test(code);
  return isOurs ? error : new CodedHttpException(422, "backup_unreadable", "The backup is damaged or not a database of the app");
}

interface Restore {
  backup: Backup;
  /**
   * Saves pre-restore-<time>_<version>.db and stages the restore. Call once writes stopped: later writes are
   * lost
   */
  finish: () => void;
}

/** Caller restarts with `finish` last (see `applyPendingRestore`). Nothing changes if this throws */
export function restoreBackup(ctx: ServiceCtx, name: string, actorId: string, now = new Date()): Promise<Restore> {
  return whileAlone(ctx, async () => {
    const { path, backup } = backupPath(ctx, name);
    const databaseFile = ctx.config.storage.database_file;
    const draft = draftFile(databaseFile);
    const needed = backup.sizeBytes + databaseSize(ctx.db);
    assertRoomFor(needed, dirname(draft));
    assertRoomFor(needed, backupDirOf(ctx.config));
    const stateBefore = backupFileName("pre-restore", now, { version: appVersion });
    removeDatabase(draft);
    try {
      await copyFile(path, draft);
      // The backup's mode may be anything: owner read and write only
      chmodSync(draft, 0o600);
      const db = openDatabase(draft);
      try {
        prepare(ctx, db, now, { name, actorId, stateBefore });
      } finally {
        closeDatabase(db);
      }
    } catch (error) {
      removeDatabase(draft);
      const answer = restoreError(error);
      ctx.log.warn("backups", "Backup not restored", { name, actorId, error });
      throw answer;
    }
    ctx.log.info("backups", "Restoring a backup", { name, actorId, stateBefore });
    return { backup, finish: () => finishRestore(ctx, name, now) };
  }, { isLast: true });
}

function finishRestore(ctx: ServiceCtx, name: string, now: Date): void {
  const databaseFile = ctx.config.storage.database_file;
  const draft = draftFile(databaseFile);
  try {
    writeBackup(ctx, { prefix: "pre-restore", now });
    renameSync(draft, pendingFile(databaseFile));
  } catch (error) {
    // No copy means no way back, so keep the current database
    ctx.log.error("backups", "Backup not restored: the current state could not be copied", { name, error });
    removeDatabase(draft);
  }
}

/** Runs before the database opens; safe to repeat if interrupted: old journals go first */
export function applyPendingRestore(databaseFile: string): boolean {
  removeDatabase(draftFile(databaseFile));
  if (!isRestorePending(databaseFile)) {
    return false;
  }
  const target = realFile(databaseFile);
  removeJournals(target);
  renameSync(pendingFile(databaseFile), target);
  return true;
}
