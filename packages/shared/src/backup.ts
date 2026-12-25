import type { BackupSchedule } from "./backupSchedule";
import { z } from "zod";
import { backupHourSteps } from "./backupSchedule";
import { atLeastOneField } from "./schemaParts";

export const backupKinds = ["manual", "auto", "scheduled", "restore"] as const;
export type BackupKind = (typeof backupKinds)[number];

/** An entry of `GET /api/v1/admin/backups`; `name` is the file name and the id in the download, restore and delete URLs */
export interface Backup {
  name: string;
  /** `auto` copies are made before a migration at startup, `scheduled` ones by the schedule, `restore` ones before a backup is restored */
  kind: BackupKind;
  /** The version of the app whose data it holds: for an `auto` copy the one from before the update; null when that is unknown */
  version: string | null;
  sizeBytes: number;
  /** ISO time the file was written */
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

/** What the server backs up on its own. An admin changes it in the app; `storage.backups.*` holds until then. */
export const backupSettingsSchema = z.strictObject({
  scheduled: z.boolean(),
  schedule: scheduleSchema,
  /** Scheduled copies kept */
  scheduledKeep: z.number().int().min(1).max(maxScheduledBackups),
  /** Whether the database is copied before an update migrates it */
  beforeUpdate: z.boolean(),
  /** Copies from before an update kept */
  updateKeep: z.number().int().min(1).max(maxUpdateBackups),
});

export type BackupSettings = z.infer<typeof backupSettingsSchema>;

/** PATCH body: any subset, at least one field */
export const backupSettingsPatchSchema = backupSettingsSchema.partial().refine(...atLeastOneField);

/** The answer of `PATCH /api/v1/admin/backups/settings`, and part of the list */
export interface BackupSettingsInfo {
  settings: BackupSettings;
  /** The server's time zone (`server.timezone`), which the schedule goes by */
  timeZone: string;
}

/** The answer of `GET /api/v1/admin/backups` */
export interface BackupList extends BackupSettingsInfo {
  backups: Backup[];
}

const patterns: Record<BackupKind, RegExp> = {
  manual: /^backup-[\w.-]{1,100}\.db$/,
  auto: /^pre-migration-[\w.-]{1,100}\.db$/,
  scheduled: /^scheduled-[\w.-]{1,100}\.db$/,
  restore: /^pre-restore-[\w.-]{1,100}\.db$/,
};

/** The kind of backup a file name stands for; null for any other name, so it is never served, restored or deleted */
export function backupKindOf(name: string): BackupKind | null {
  if (name.includes("..")) {
    return null;
  }
  return backupKinds.find((kind) => patterns[kind].test(name)) ?? null;
}
