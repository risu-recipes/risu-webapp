import { saveUrl } from "./saveUrl";

const revokeDelayMs = 60_000;

/** Hands a file to the browser to save under the given name. */
export function saveBlob(blob: Blob, fileName: string): void {
  const href = URL.createObjectURL(blob);
  saveUrl(href, fileName);
  // iOS Safari reads the blob after click() returns; revoking at once can cancel the download
  setTimeout(() => URL.revokeObjectURL(href), revokeDelayMs);
}
