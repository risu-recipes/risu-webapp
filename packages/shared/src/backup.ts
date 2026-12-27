import type { BackupSchedule } from "./backupSchedule";
import { z } from "zod";
import { backupHourSteps } from "./backupSchedule";
import { atLeastOneField } from "./schemaParts";

export const backupKinds = ["manual", "auto", "scheduled", "restore"] as const;
export type BackupKind = (typeof backupKinds)[number];

/** `name` is the file name and the id in download, restore and delete URLs */
export interface Backup {
  name: string;
  /** `auto`: before a startup migration; `restore`: before a backup is restored */
  kind: BackupKind;
  /** For an `auto` copy the version before the update; null when unknown */
  version: string | null;
  sizeBytes: number;
  createdAt: string;
}

export const maxScheduledBackups = 365;
export const maxUpdateBackups = 100;

const timeSchema = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, "Use a time like 03:00").describe("In the server's time zone");

const scheduleSchema: z.ZodType<BackupSchedule, BackupSchedule> = z.discriminatedUnion("every", [
  z.strictObject({ every: z.literal("hours"), hours: z.literal(backupHourSteps), time: timeSchema }),
  z.strictObject({ every: z.literal("day"), time: timeSchema }),
  z.strictObject({
    every: z.literal("week"),
    weekdays: z.array(z.number().int().min(1).max(7)).min(1).max(7).refine((days) => new Set(days).size === days.length, "Name each day once").describe("1 for Monday to 7 for Sunday"),
    time: timeSchema,
  }),
  z.strictObject({ every: z.literal("month"), day: z.number().int().min(1).max(31).describe("The last day in a month that is shorter"), time: timeSchema }),
]);

/** `storage.backups.*` holds until an admin changes it in the app */
export const backupSettingsSchema = z.strictObject({
  scheduled: z.boolean(),
  schedule: scheduleSchema,
  scheduledKeep: z.number().int().min(1).max(maxScheduledBackups),
  beforeUpdate: z.boolean(),
  updateKeep: z.number().int().min(1).max(maxUpdateBackups),
});

export type BackupSettings = z.infer<typeof backupSettingsSchema>;

export const backupSettingsPatchSchema = backupSettingsSchema.partial().refine(...atLeastOneField);

export interface BackupSettingsInfo {
  settings: BackupSettings;
  /** `server.timezone`, which the schedule goes by */
  timeZone: string;
}

export interface BackupList extends BackupSettingsInfo {
  backups: Backup[];
}

const patterns: Record<BackupKind, RegExp> = {
  manual: /^backup-[\w.-]{1,100}\.db$/,
  auto: /^pre-migration-[\w.-]{1,100}\.db$/,
  scheduled: /^scheduled-[\w.-]{1,100}\.db$/,
  restore: /^pre-restore-[\w.-]{1,100}\.db$/,
};

/** Null for other names, so they are never served, restored or deleted */
export function backupKindOf(name: string): BackupKind | null {
  if (name.includes("..")) {
    return null;
  }
  return backupKinds.find((kind) => patterns[kind].test(name)) ?? null;
}
