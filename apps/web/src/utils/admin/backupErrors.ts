import { isApiRequestError } from "../../api/client";

/** Why creating a backup failed, as the key of the message under `admin:backups.errors` */
export function createBackupFailure(error: unknown): "running" | "tooMany" | "other" {
  if (!isApiRequestError(error)) return "other";
  if (error.status === 409) return "running";
  return error.status === 429 ? "tooMany" : "other";
}
