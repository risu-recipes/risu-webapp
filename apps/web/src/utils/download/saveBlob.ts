const revokeDelayMs = 60_000;

/** Hands a file to the browser to save under the given name. */
export function saveBlob(blob: Blob, fileName: string): void {
  const href = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = href;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // iOS Safari reads the blob after click() returns; revoking at once can cancel the download
  setTimeout(() => URL.revokeObjectURL(href), revokeDelayMs);
}
