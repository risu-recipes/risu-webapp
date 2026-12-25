import type { Backup } from "@risu/shared/backup";
import type { ServiceCtx } from "../../context";
import { mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { lastBackupRun } from "@risu/shared/backupSchedule";
import { databaseSize } from "../../db/copyDatabase";
import { every } from "../jobs/every";
import { hasRoomFor, spaceOf } from "../storage/freeSpace";
import { backupDirOf, createBackup, isBackupRunning, listBackups } from "./backups";
import { readBackupSettings, scheduleStartedAt, startScheduleAt } from "./backupSettings";

const checkEveryMs = 60 * 1000;
/** After a run that failed or found no room; every minute would fill the log */
export const retryAfterMs = 60 * 60 * 1000;

const scheduledBackups = (ctx: ServiceCtx) => listBackups(ctx).filter((backup) => backup.kind === "scheduled");

/** Whether a run of the schedule passed since the last backup of it, also while the server was off. The first one is due at once. */
export function isBackupDue(ctx: ServiceCtx, now = new Date()): boolean {
  const { scheduled, schedule } = readBackupSettings(ctx);
  if (!scheduled) {
    return false;
  }
  // The files count as well: a restored database does not know of the backups made since. Not one from a clock that was ahead.
  const done = [scheduleStartedAt(ctx), ...scheduledBackups(ctx).map((backup) => new Date(backup.createdAt))].filter((at) => at !== null && at <= now);
  const run = lastBackupRun(schedule, now, ctx.config.server.timezone);
  return done.length === 0 || (run !== null && done.every((at) => at! < run));
}

/**
 * Makes the scheduled backup (scheduled-<time>_<version>.db), then removes the oldest ones beyond the number to keep. No other
 * kind of copy is ever touched. Null when the disk is nearly full.
 */
export async function makeScheduledBackup(ctx: ServiceCtx, now = new Date()): Promise<Backup | null> {
  const { scheduledKeep } = readBackupSettings(ctx);
  if (!hasRoomForNext(ctx, scheduledKeep)) {
    ctx.log.warn("backups", "Scheduled backup skipped: not enough free space", { sizeBytes: databaseSize(ctx.db), freeBytes: spaceOf(backupDirOf(ctx.config)).free });
    return null;
  }
  const backup = await createBackup(ctx, { now, prefix: "scheduled" });
  startScheduleAt(ctx, now);
  for (const { name } of beyond(ctx, scheduledKeep).filter((old) => old.name !== backup.name)) {
    deleteOld(ctx, name);
  }
  return backup;
}

/**
 * The oldest ones beyond the number to keep. Those from a clock that was ahead count as the oldest, or they would stay
 * for good. When most of them are ahead, the clock is behind instead (not set yet after a start) and none may go.
 */
function beyond(ctx: ServiceCtx, keep: number): Backup[] {
  const now = new Date().toISOString();
  const backups = scheduledBackups(ctx);
  const ahead = backups.filter((backup) => backup.createdAt > now);
  const past = backups.filter((backup) => backup.createdAt <= now);
  return ahead.length > past.length ? [] : [...past, ...ahead].slice(keep);
}

function deleteOld(ctx: ServiceCtx, name: string): void {
  rmSync(join(backupDirOf(ctx.config), name), { force: true });
  ctx.log.info("backups", "Old scheduled backup deleted", { name });
}

/** Whether the next one fits; when it only does without the copies it replaces anyway, those go first */
function hasRoomForNext(ctx: ServiceCtx, keep: number): boolean {
  const dir = backupDirOf(ctx.config);
  mkdirSync(dir, { recursive: true });
  const needed = databaseSize(ctx.db);
  const space = spaceOf(dir);
  if (hasRoomFor(needed, space)) {
    return true;
  }
  const replaced = beyond(ctx, Math.max(1, keep - 1));
  if (!hasRoomFor(needed - replaced.reduce((sum, backup) => sum + backup.sizeBytes, 0), space)) {
    return false;
  }
  replaced.forEach(({ name }) => deleteOld(ctx, name));
  return true;
}

/** Checks now and then every minute whether a scheduled backup is due; returns the function that stops it */
export function startScheduledBackups(ctx: ServiceCtx, intervalMs = checkEveryMs): () => void {
  let waitUntil = 0;
  const run = async () => {
    // One made by hand at the same moment is not an error: the next check tries again
    const wait = waitUntil - Date.now();
    // Longer than it ever waits: the clock was set back meanwhile
    const isWaiting = wait > 0 && wait <= retryAfterMs;
    if (isBackupRunning(ctx) || isWaiting || !isBackupDue(ctx)) {
      return;
    }
    waitUntil = Date.now() + retryAfterMs;
    if (await makeScheduledBackup(ctx)) {
      waitUntil = 0;
    }
  };
  return every(ctx.log, { name: "Scheduled backup", area: "backups", intervalMs, run });
}
