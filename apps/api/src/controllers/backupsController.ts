import type { BackupList } from "@risu/shared/backup";
import type { Context } from "hono";
import type { AppContext } from "../context";
import { currentUser } from "../lib/auth/permissions";
import { backupPath, createBackup, deleteBackup, listBackups } from "../lib/backups/backups";
import { pathParam } from "../lib/http/pathParam";

export function getBackups(ctx: AppContext) {
  return (c: Context) => {
    const { keep, daily, daily_keep: dailyKeep } = ctx.config.storage.backups;
    return c.json({ backups: listBackups(ctx), settings: { keep, daily, dailyKeep } } satisfies BackupList);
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

export function removeBackup(ctx: AppContext) {
  return (c: Context) => {
    deleteBackup(ctx, pathParam(c, "name"));
    return c.body(null, 204);
  };
}
