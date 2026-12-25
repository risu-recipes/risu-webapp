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

/** The file itself when the configured one is a link to it, so the link stays */
const realFile = (databaseFile: string) => (existsSync(databaseFile) ? realpathSync(databaseFile) : databaseFile);
/** The database a restore left ready next to the current one; the next start puts it in its place */
const pendingFile = (databaseFile: string) => `${realFile(databaseFile)}.restore`;
/** Until it is checked and complete it has this name, which no start looks at */
const draftFile = (databaseFile: string) => `${realFile(databaseFile)}.restore.tmp`;

/** Whether a restored database waits for the next start, which then replaces the current one */
export const isRestorePending = (databaseFile: string): boolean => existsSync(pendingFile(databaseFile));

/** SQLite keeps recent changes in these two next to a database, and would add those of another one to it */
function removeJournals(file: string): void {
  rmSync(`${file}-wal`, { force: true });
  rmSync(`${file}-shm`, { force: true });
}

function removeDatabase(file: string): void {
  rmSync(file, { force: true });
  removeJournals(file);
}

/** What must not come back with the database of then */
function dropPassing(db: Db): void {
  // Sessions, reset links and devices without a second factor that ended or were used since would work again
  db.delete(session).run();
  db.delete(verification).run();
  // An AI that was disconnected since would be connected again; the others hold newer tokens, which it does not know
  db.delete(oauthRequests).run();
  db.delete(oauthGrants).run();
  // What was still to be sent then was sent long ago
  db.delete(webhookDeliveries).where(eq(webhookDeliveries.status, "pending")).run();
}

/**
 * Makes the database of a backup one the server can start on: everything that can fail does so here, while the server
 * still runs on its own. Throws when it cannot.
 */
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
  // These belong to the backups in the folder, which stay: with fewer to keep, newer ones would be deleted
  copyBackupSettings(ctx, { db });
  writeStored({ db }, "appVersion", appVersion);
  // Tells open apps that what they hold is from another state (see the hello of the live channel)
  writeStored({ db }, "restoredAt", now.toISOString());
  // The log goes back with the rest, so the new one has to say where it comes from
  db.insert(logEntries).values({ time: new Date(), level: "info", area: "backups", message: "Backup restored", fields: entry }).run();
  // Everything into the one file that gets renamed; this fails when something of it would stay in a journal
  if (db.$client.query("PRAGMA journal_mode = DELETE").values()[0]?.[0] !== "delete") {
    throw new Error("The restored database could not be closed");
  }
}

/** The code of SQLite or of the file system; Drizzle wraps the error of a migration into one without a code */
function codeOf(error: unknown): string {
  for (let current = error; current instanceof Error; current = current.cause) {
    if ("code" in current && typeof current.code === "string") {
      return current.code;
    }
  }
  return "";
}

/** The answer to a failed restore; only what is wrong with the backup itself may say so, or somebody deletes a good one */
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
  /** The backup the server goes back to */
  backup: Backup;
  /**
   * Copies the current state (pre-restore-<time>_<version>.db) and leaves the restored database for the next start.
   * To be called when nothing writes any more, right before the database closes: what is written later is in neither.
   */
  finish: () => void;
}

/**
 * Gets a backup ready to replace the database. The caller then restarts the server with `finish` as its last step, and
 * it starts with the backup (`applyPendingRestore`). When this throws, nothing changed.
 */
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
      // A copy has the mode of the backup, which may come from elsewhere: nobody else may read it, and the app has to write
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
    // Without the copy there is no way back, so the server starts with the current database again
    ctx.log.error("backups", "Backup not restored: the current state could not be copied", { name, error });
    removeDatabase(draft);
  }
}

/**
 * Puts the database a restore left ready in the place of the current one; before the database is opened. Cut off
 * halfway, the next start does it again: the old journals go first, so they never meet the restored database.
 */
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
