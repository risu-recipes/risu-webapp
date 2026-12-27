import { saveUrl } from "../utils/download/saveUrl";
import { apiBase, request } from "./client";

/** A plain link keeps large exports out of memory. A refused link shows no message, so check checkPath first */
export async function downloadFile(path: string, fallbackName: string, checkPath: string): Promise<void> {
  await request(checkPath);
  saveUrl(`${apiBase}${path}`, fallbackName);
}
