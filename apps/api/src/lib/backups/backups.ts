import type { Backup } from "@risu/shared/backup";
import type { AppContext } from "../../context";
import { existsSync, lstatSync, mkdirSync, readdirSync, renameSync, rmSync } from "node:fs";
import { join } from "node:path";
import { backupKindOf } from "@risu/shared/backup";
import { CodedHttpException } from "../http/errors";

type Ctx = Pick<AppContext, "db" | "config" | "log">;

export function backupDirOf(config: AppContext["config"]): string {
  return join(config.storage.data_dir, "backups");
}

// One backup at a time per database, so two admins (or a double click) cannot pile up copies
const running = new WeakSet<object>();

/**
 * A consistent copy of the database (VACUUM INTO, safe while the app writes) as backup-<time>.db.
 * Written under a temporary name first, so a half-written file never shows up in the list.
 * Images are not part of the copy: they live in storage.images_dir and are backed up as files.
 */
export async function createBackup(ctx: Ctx, options: { now?: Date; pause?: () => Promise<unknown> } = {}): Promise<Backup> {
  if (running.has(ctx.db)) {
    throw new CodedHttpException(409, "conflict", "A backup is already running");
  }
  running.add(ctx.db);
  try {
    // VACUUM INTO blocks the event loop; yielding first lets a parallel request see the flag and get its 409
    await (options.pause ?? (() => Bun.sleep(0)))();
    const dir = backupDirOf(ctx.config);
    mkdirSync(dir, { recursive: true });
    const name = `backup-${(options.now ?? new Date()).toISOString().replaceAll(/[:.]/g, "-")}.db`;
    const file = join(dir, name);
    if (existsSync(file)) {
      throw new CodedHttpException(409, "conflict", "A backup with this timestamp exists already");
    }
    const partial = `${file}.tmp`;
    rmSync(partial, { force: true });
    const started = Date.now();
    try {
      ctx.db.$client.run("VACUUM INTO ?", [partial]);
      renameSync(partial, file);
    } catch (error) {
      // A full disk can leave a half-written copy that would otherwise stay until the next backup
      rmSync(partial, { force: true });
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
export function listBackups(ctx: Ctx): Backup[] {
  const dir = backupDirOf(ctx.config);
  if (!existsSync(dir)) {
    return [];
  }
  return readdirSync(dir)
    .flatMap((name) => describe(dir, name) ?? [])
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.name.localeCompare(a.name));
}

/** The path of a backup by name; 404 for anything that is not a backup file of ours (also for names with path parts) */
export function backupPath(ctx: Ctx, name: string): { path: string; backup: Backup } {
  const dir = backupDirOf(ctx.config);
  const backup = describe(dir, name);
  if (!backup) {
    throw new CodedHttpException(404, "not_found", "Backup not found");
  }
  return { path: join(dir, name), backup };
}

export function deleteBackup(ctx: Ctx, name: string): void {
  rmSync(backupPath(ctx, name).path);
  ctx.log.info("backups", "Backup deleted", { name });
}
