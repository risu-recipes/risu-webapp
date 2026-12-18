import { fileNameFromDisposition } from "../utils/download/fileNameFromDisposition";
import { apiBase, ApiRequestError, toRequestError } from "./client";

const revokeDelayMs = 60_000;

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
  const blob = await response.blob();
  const href = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = href;
  link.download = fileNameFromDisposition(response.headers.get("Content-Disposition"), fallbackName);
  document.body.appendChild(link);
  link.click();
  link.remove();
  // iOS Safari reads the blob after click() returns; revoking at once can cancel the download
  setTimeout(() => URL.revokeObjectURL(href), revokeDelayMs);
}
