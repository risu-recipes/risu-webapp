import type { Backup, BackupList, BackupSettings, BackupSettingsInfo } from "@risu/shared/backup";
import { apiBase, request } from "./client";

const backupPath = (name: string) => `/admin/backups/${encodeURIComponent(name)}`;

export async function listBackups(): Promise<BackupList> {
  return request<BackupList>("/admin/backups");
}

export async function createBackup(): Promise<Backup> {
  return (await request<{ backup: Backup }>("/admin/backups", { method: "POST" })).backup;
}

/** For a plain link, so the browser streams to disk instead of buffering in memory */
export function backupDownloadUrl(name: string): string {
  return `${apiBase}${backupPath(name)}`;
}

export async function deleteBackup(name: string): Promise<void> {
  await request(backupPath(name), { method: "DELETE" });
}

export async function updateBackupSettings(patch: Partial<BackupSettings>): Promise<BackupSettingsInfo> {
  return request<BackupSettingsInfo>("/admin/backups/settings", { method: "PATCH", body: patch });
}

/** The server restarts afterwards and every session has ended */
export async function restoreBackup(name: string): Promise<void> {
  await request(`${backupPath(name)}/restore`, { method: "POST" });
}
