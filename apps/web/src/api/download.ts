import { saveUrl } from "../utils/download/saveUrl";
import { apiBase, request } from "./client";

/**
 * Saves a file of `/api/v1` through a plain link: the browser streams it to disk with the session cookie and names it as
 * the server says (`fallbackName` otherwise). Fetching it first would hold all of it in memory, which ends the tab on a
 * phone for a large export. A link the server refuses is the browser's failed download and no message of ours, so
 * `checkPath` is asked first: it answers what the download would (no connection, session ended, over the rate limit).
 */
export async function downloadFile(path: string, fallbackName: string, checkPath: string): Promise<void> {
  await request(checkPath);
  saveUrl(`${apiBase}${path}`, fallbackName);
}
