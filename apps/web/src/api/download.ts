import { fileNameFromDisposition } from "../utils/download/fileNameFromDisposition";
import { saveBlob } from "../utils/download/saveBlob";
import { apiBase, send } from "./client";

/** Fetches a file from `/api/v1` and hands it to the browser to save, under the name the server gives it. It may take as long as it needs. */
export async function downloadFile(path: string, fallbackName: string): Promise<void> {
  await send(`${apiBase}${path}`, {}, async (response) =>
    saveBlob(await response.blob(), fileNameFromDisposition(response.headers.get("Content-Disposition"), fallbackName)));
}
