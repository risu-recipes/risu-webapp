/** A name for an entry or a folder of a zip, without the folders before it */
export function baseName(path: string): string {
  return path.slice(path.lastIndexOf("/") + 1);
}

export function folderOf(path: string): string {
  return path.slice(0, path.lastIndexOf("/") + 1);
}

/** Files a Mac adds when it zips a folder, and hidden files */
export function isJunkEntry(path: string): boolean {
  return path.startsWith("__MACOSX/") || path.split("/").some((segment) => segment.startsWith("."));
}
