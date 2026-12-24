import type { Backup } from "@risu/shared/backup";
import type { AppContext, ServiceCtx } from "../../context";
import { existsSync, lstatSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { backupKindOf } from "@risu/shared/backup";
import { dayMs } from "@risu/shared/calendarDate";
import { copyDatabase, databaseSize } from "../../db/copyDatabase";
import { CodedHttpException } from "../http/errors";
import { every } from "../jobs/every";
import { assertRoomFor, hasRoomFor, spaceOf } from "../storage/freeSpace";

export function backupDirOf(config: AppContext["config"]): string {
  return join(config.storage.data_dir, "backups");
}

// One backup at a time per database, so two admins (or a double click) cannot pile up copies
const running = new WeakSet<object>();

/**
 * A consistent copy of the database (VACUUM INTO, safe while the app writes) as backup-<time>.db.
 * Images are not part of the copy: they live in storage.images_dir and are backed up as files.
 */
export async function createBackup(ctx: ServiceCtx, options: { now?: Date; pause?: () => Promise<unknown>; prefix?: "backup" | "daily" } = {}): Promise<Backup> {
  if (running.has(ctx.db)) {
    throw new CodedHttpException(409, "conflict", "A backup is already running");
  }
  running.add(ctx.db);
  try {
    // VACUUM INTO blocks the event loop; yielding first lets a parallel request see the flag and get its 409
    await (options.pause ?? (() => Bun.sleep(0)))();
    const dir = backupDirOf(ctx.config);
    mkdirSync(dir, { recursive: true });
    const name = `${options.prefix ?? "backup"}-${(options.now ?? new Date()).toISOString().replaceAll(/[:.]/g, "-")}.db`;
    const file = join(dir, name);
    if (existsSync(file)) {
      throw new CodedHttpException(409, "conflict", "A backup with this timestamp exists already");
    }
    assertRoomFor(databaseSize(ctx.db), dir);
    const started = Date.now();
    try {
      copyDatabase(ctx.db, file);
    } catch (error) {
      ctx.log.error("backups", "Backup failed", { name, error });
      throw error;
    }
    const backup = describe(dir, name)!;
    ctx.log.info("backups", "Backup created", { name, sizeBytes: backup.sizeBytes, durationMs: Date.now() - started });
    return backup;
  } finally {
    running.delete(ctx.db);
  }
}

function describe(dir: string, name: string): Backup | null {
  const kind = backupKindOf(name);
  if (!kind) {
    return null;
  }
  // lstat: a symlink in the folder is never followed
  const stat = lstatSync(join(dir, name), { throwIfNoEntry: false });
  if (!stat?.isFile()) {
    return null;
  }
  return { name, kind, sizeBytes: stat.size, createdAt: stat.mtime.toISOString() };
}

/** Manual and automatic backups, newest first */
export function listBackups(ctx: ServiceCtx): Backup[] {
  const dir = backupDirOf(ctx.config);
  if (!existsSync(dir)) {
    return [];
  }
  return readdirSync(dir)
    .flatMap((name) => describe(dir, name) ?? [])
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.name.localeCompare(a.name));
}

/** The path of a backup by name; 404 for anything that is not a backup file of ours (also for names with path parts) */
export function backupPath(ctx: ServiceCtx, name: string): { path: string; backup: Backup } {
  const dir = backupDirOf(ctx.config);
  const backup = describe(dir, name);
  if (!backup) {
    throw new CodedHttpException(404, "not_found", "Backup not found");
  }
  return { path: join(dir, name), backup };
}

export function deleteBackup(ctx: ServiceCtx, name: string): void {
  rmSync(backupPath(ctx, name).path);
  ctx.log.info("backups", "Backup deleted", { name });
}

/** A daily backup is made when the newest one is older than this */
const dailyIntervalMs = dayMs;

/**
 * One daily backup (daily-<time>.db) when there is none from the last 24 hours, then the oldest ones beyond
 * `storage.backups.daily_keep` are removed. Manual and pre-migration copies are never touched. Returns the new
 * backup, or null when nothing was due or the disk is nearly full.
 */
export async function runDailyBackup(ctx: ServiceCtx, now = new Date()): Promise<Backup | null> {
  const newest = listBackups(ctx).find((backup) => backup.kind === "daily");
  if (newest && now.getTime() - new Date(newest.createdAt).getTime() < dailyIntervalMs) {
    return null;
  }
  if (!hasRoomForDaily(ctx)) {
    ctx.log.warn("backups", "Daily backup skipped: not enough free space", { sizeBytes: databaseSize(ctx.db), freeBytes: spaceOf(backupDirOf(ctx.config)).free });
    return null;
  }
  const backup = await createBackup(ctx, { now, prefix: "daily" });
  deleteDailyBeyond(ctx, ctx.config.storage.backups.daily_keep);
  return backup;
}

function deleteDailyBeyond(ctx: ServiceCtx, keep: number): void {
  for (const { name } of listBackups(ctx).filter((backup) => backup.kind === "daily").slice(keep)) {
    rmSync(join(backupDirOf(ctx.config), name), { force: true });
    ctx.log.info("backups", "Old daily backup deleted", { name });
  }
}

/** Whether the next daily backup fits; when it only does without the copies it replaces anyway, those go first */
function hasRoomForDaily(ctx: ServiceCtx): boolean {
  const dir = backupDirOf(ctx.config);
  mkdirSync(dir, { recursive: true });
  const needed = databaseSize(ctx.db);
  const space = spaceOf(dir);
  if (hasRoomFor(needed, space)) {
    return true;
  }
  const kept = Math.max(1, ctx.config.storage.backups.daily_keep - 1);
  const replaced = listBackups(ctx).filter((backup) => backup.kind === "daily").slice(kept);
  if (!hasRoomFor(needed - replaced.reduce((sum, backup) => sum + backup.sizeBytes, 0), space)) {
    return false;
  }
  deleteDailyBeyond(ctx, kept);
  return true;
}

/** Checks now and then every `intervalMs` whether a daily backup is due; returns the function that stops it. Does nothing when `storage.backups.daily` is off. */
export function startDailyBackup(ctx: ServiceCtx, intervalMs = 60 * 60 * 1000): () => void {
  if (!ctx.config.storage.backups.daily) {
    return () => {};
  }
  // A manual backup running at the same moment is not an error: the next check tries again
  const run = async () => (running.has(ctx.db) ? null : runDailyBackup(ctx));
  return every(ctx.log, { name: "Daily backup", area: "backups", intervalMs, run });
}
