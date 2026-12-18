import type { Backup } from "@risu/shared/backup";
import { apiBase, request } from "./client";

const backupPath = (name: string) => `/admin/backups/${encodeURIComponent(name)}`;

export async function listBackups(): Promise<Backup[]> {
  return (await request<{ backups: Backup[] }>("/admin/backups")).backups;
}

export async function createBackup(): Promise<Backup> {
  return (await request<{ backup: Backup }>("/admin/backups", { method: "POST" })).backup;
}

/** For a plain link: the browser streams the file to disk with the session cookie, instead of buffering it in memory. */
export function backupDownloadUrl(name: string): string {
  return `${apiBase}${backupPath(name)}`;
}

export async function deleteBackup(name: string): Promise<void> {
  await request(backupPath(name), { method: "DELETE" });
}
