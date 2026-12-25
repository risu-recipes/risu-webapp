import type { BackupList, BackupSettingsInfo } from "@risu/shared/backup";
import type { Context } from "hono";
import type { AppContext } from "../context";
import { backupSettingsPatchSchema } from "@risu/shared/backup";
import { currentUser } from "../lib/auth/permissions";
import { backupPath, createBackup, deleteBackup, listBackups } from "../lib/backups/backups";
import { readBackupSettings, updateBackupSettings } from "../lib/backups/backupSettings";
import { restoreBackup } from "../lib/backups/restore";
import { parseJsonBody } from "../lib/http/parseBody";
import { pathParam } from "../lib/http/pathParam";

const settingsInfo = (ctx: AppContext): BackupSettingsInfo => ({ settings: readBackupSettings(ctx), timeZone: ctx.config.server.timezone });

export function getBackups(ctx: AppContext) {
  return (c: Context) => c.json({ backups: listBackups(ctx), ...settingsInfo(ctx) } satisfies BackupList);
}

export function patchBackupSettings(ctx: AppContext) {
  return async (c: Context) => {
    updateBackupSettings(ctx, backupSettingsPatchSchema.parse(await parseJsonBody(c)), currentUser(c).id);
    return c.json(settingsInfo(ctx));
  };
}

export function postBackup(ctx: AppContext) {
  return async (c: Context) => c.json({ backup: await createBackup(ctx) }, 201);
}

export function getBackupFile(ctx: AppContext) {
  return (c: Context) => {
    const name = pathParam(c, "name");
    const { path, backup } = backupPath(ctx, name);
    // A download takes the whole database out of the server, so it is logged like a change
    ctx.log.info("backups", "Backup downloaded", { name, sizeBytes: backup.sizeBytes, userId: currentUser(c).id });
    return c.body(Bun.file(path).stream(), 200, {
      "Content-Type": "application/vnd.sqlite3",
      "Content-Length": String(backup.sizeBytes),
      "Content-Disposition": `attachment; filename="${backup.name}"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    });
  };
}

/** Answers with the backup the server goes back to; it restarts right after, and every session has ended then */
export function postRestoreBackup(ctx: AppContext) {
  return async (c: Context) => {
    const { backup, finish } = await restoreBackup(ctx, pathParam(c, "name"), currentUser(c).id);
    ctx.restart(finish);
    return c.json({ backup }, 202);
  };
}

export function removeBackup(ctx: AppContext) {
  return (c: Context) => {
    deleteBackup(ctx, pathParam(c, "name"));
    return c.body(null, 204);
  };
}
