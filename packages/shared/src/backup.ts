export const backupKinds = ["manual", "auto", "daily"] as const;
export type BackupKind = (typeof backupKinds)[number];

/** An entry of `GET /api/v1/admin/backups`; `name` is the file name and the id in the download and delete URLs */
export interface Backup {
  name: string;
  /** `auto` copies are made before a migration at startup, `daily` ones by the daily backup job */
  kind: BackupKind;
  sizeBytes: number;
  /** ISO time the file was written */
  createdAt: string;
}

/** The automatic backup settings (`storage.backups.*` in config.yaml), read-only in the app */
export interface BackupSettings {
  /** Pre-migration copies kept; 0 means none are made */
  keep: number;
  /** Whether the daily backup job runs */
  daily: boolean;
  /** Daily copies kept */
  dailyKeep: number;
}

/** The answer of `GET /api/v1/admin/backups` */
export interface BackupList {
  backups: Backup[];
  settings: BackupSettings;
}

const manualPattern = /^backup-[\w.-]{1,64}\.db$/;
const autoPattern = /^pre-migration-[\w.-]{1,64}\.db$/;
const dailyPattern = /^daily-[\w.-]{1,64}\.db$/;

/** The kind of backup a file name stands for; null for any other name, so it is never served or deleted */
export function backupKindOf(name: string): BackupKind | null {
  if (name.includes("..")) {
    return null;
  }
  if (manualPattern.test(name)) {
    return "manual";
  }
  if (dailyPattern.test(name)) {
    return "daily";
  }
  return autoPattern.test(name) ? "auto" : null;
}
