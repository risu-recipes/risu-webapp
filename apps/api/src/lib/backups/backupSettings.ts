import type { BackupSettings } from "@risu/shared/backup";
import type { AppContext, DbConfigCtx, DbCtx, ServiceCtx } from "../../context";
import { backupSettingsSchema } from "@risu/shared/backup";
import { deleteStored, hasStoredValues, readStored, writeStored } from "../instance/storedValue";

/** What holds until an admin changes the settings in the app */
function fromConfig({ storage: { backups } }: Pick<AppContext["config"], "storage">): BackupSettings {
  return {
    scheduled: backups.scheduled,
    schedule: { every: "day", time: "03:00" },
    scheduledKeep: backups.scheduled_keep,
    beforeUpdate: backups.keep > 0,
    updateKeep: backups.keep > 0 ? backups.keep : 5,
  };
}

export function readBackupSettings(ctx: DbConfigCtx): BackupSettings {
  const stored = backupSettingsSchema.safeParse(readStored(ctx, "backups"));
  return stored.success ? stored.data : fromConfig(ctx.config);
}

/** The same before the migrations ran: a new database has no table for them yet */
export function backupSettingsBeforeMigrating(ctx: DbConfigCtx): BackupSettings {
  return hasStoredValues(ctx) ? readBackupSettings(ctx) : fromConfig(ctx.config);
}

export function updateBackupSettings(ctx: ServiceCtx, patch: Partial<BackupSettings>, actorId: string, now = new Date()): BackupSettings {
  const settings = { ...readBackupSettings(ctx), ...patch };
  writeStored(ctx, "backups", settings);
  if (patch.schedule || patch.scheduled) {
    // A time that passed before the change is not made up for: the new schedule starts with its next run
    startScheduleAt(ctx, now);
  }
  ctx.log.info("backups", "Changed the backup settings", { actorId, changes: patch });
  return settings;
}

/** Makes the settings and the schedule of one database those of another, also when nobody ever changed them */
export function copyBackupSettings(from: DbCtx, to: DbCtx): void {
  for (const key of ["backups", "backupsDueAfter"] as const) {
    const value = readStored(from, key);
    if (value === undefined) {
      deleteStored(to, key);
    } else {
      writeStored(to, key, value);
    }
  }
}

/** A run of the schedule up to here is done; null until the first one */
export function scheduleStartedAt(ctx: DbCtx): Date | null {
  const value = readStored(ctx, "backupsDueAfter");
  return typeof value === "string" ? new Date(value) : null;
}

export function startScheduleAt(ctx: DbCtx, at: Date): void {
  writeStored(ctx, "backupsDueAfter", at.toISOString());
}
