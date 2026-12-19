import { fileNameFromDisposition } from "../utils/download/fileNameFromDisposition";
import { saveBlob } from "../utils/download/saveBlob";
import { apiBase, ApiRequestError, toRequestError } from "./client";

/** Fetches a file from `/api/v1` and hands it to the browser to save, under the name the server gives it. */
export async function downloadFile(path: string, fallbackName: string): Promise<void> {
  let response: Response;
  try {
    response = await fetch(`${apiBase}${path}`, { credentials: "include" });
  } catch {
    throw new ApiRequestError(0, "network", "The server could not be reached");
  }
  if (!response.ok) {
    throw toRequestError(response.status, await response.json().catch(() => undefined), undefined, response.headers);
  }
  saveBlob(await response.blob(), fileNameFromDisposition(response.headers.get("Content-Disposition"), fallbackName));
}
