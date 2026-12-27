import type { Backup } from "@risu/shared/backup";
import type { AppContext, ServiceCtx } from "../../context";
import { existsSync, lstatSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { backupKindOf } from "@risu/shared/backup";
import { copyDatabase, databaseSize } from "../../db/copyDatabase";
import { CodedHttpException } from "../http/errors";
import { assertRoomFor } from "../storage/freeSpace";
import { appVersion } from "../version";
import { backupFileName, versionInName } from "./fileName";

export function backupDirOf(config: AppContext["config"]): string {
  return join(config.storage.data_dir, "backups");
}

// One backup or restore at a time per database, so copies cannot pile up
const running = new WeakSet<object>();

export const isBackupRunning = (ctx: ServiceCtx): boolean => running.has(ctx.db);

interface AloneOptions {
  pause?: () => Promise<unknown>;
  /** The server restarts after it, so nothing may follow */
  isLast?: boolean;
}

/** Answers 409 while another backup or restore runs */
export async function whileAlone<T>(ctx: ServiceCtx, work: () => Promise<T> | T, { pause = () => Bun.sleep(0), isLast = false }: AloneOptions = {}): Promise<T> {
  if (running.has(ctx.db)) {
    throw new CodedHttpException(409, "conflict", "A backup is already running");
  }
  running.add(ctx.db);
  try {
    // Copying blocks the event loop; yield so parallel requests get their 409
    await pause();
    const result = await work();
    if (!isLast) {
      running.delete(ctx.db);
    }
    return result;
  } catch (error) {
    running.delete(ctx.db);
    throw error;
  }
}

interface BackupOptions {
  now?: Date;
  prefix?: "backup" | "scheduled" | "pre-restore";
}

/** VACUUM INTO, safe during writes. Images are not included */
export async function createBackup(ctx: ServiceCtx, { pause, ...options }: BackupOptions & { pause?: () => Promise<unknown> } = {}): Promise<Backup> {
  return whileAlone(ctx, () => writeBackup(ctx, options), { pause });
}

/** Only within `whileAlone`, or last before a restart */
export function writeBackup(ctx: ServiceCtx, { now = new Date(), prefix = "backup" }: BackupOptions): Backup {
  const dir = backupDirOf(ctx.config);
  mkdirSync(dir, { recursive: true });
  const name = backupFileName(prefix, now, { version: appVersion });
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
}

function describe(dir: string, name: string): Backup | null {
  const kind = backupKindOf(name);
  if (!kind) {
    return null;
  }
  // lstat: never follow symlinks
  const stat = lstatSync(join(dir, name), { throwIfNoEntry: false });
  if (!stat?.isFile()) {
    return null;
  }
  return { name, kind, version: versionInName(name), sizeBytes: stat.size, createdAt: stat.mtime.toISOString() };
}

export function listBackups(ctx: ServiceCtx): Backup[] {
  const dir = backupDirOf(ctx.config);
  if (!existsSync(dir)) {
    return [];
  }
  return readdirSync(dir)
    .flatMap((name) => describe(dir, name) ?? [])
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.name.localeCompare(a.name));
}

/** 404 for anything but our backup files, path parts included */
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
