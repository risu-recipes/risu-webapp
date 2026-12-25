/** The longest version a name takes: the names have a limit (`backupKindOf`) */
const maxVersionLength = 40;

/** `backup-2026-12-25T03-00-00-000Z_1.2.0.db`: when it was made and the version of the app whose data it holds, if known */
export function backupFileName(prefix: string, at: Date, { schema, version }: { schema?: number; version: string | null }): string {
  const stamp = at.toISOString().replaceAll(/[:.]/g, "-");
  // A version is whatever the image was built with; the name may hold neither a path nor two dots in a row
  const safeVersion = version?.replaceAll(/[^\w.-]/g, "-").replaceAll(/\.{2,}/g, ".").slice(0, maxVersionLength).replace(/\.$/, "");
  return `${prefix}-${stamp}${schema === undefined ? "" : `-v${schema}`}${safeVersion ? `_${safeVersion}` : ""}.db`;
}

/** The version in the name of a backup; null for one without */
export function versionInName(name: string): string | null {
  return /^[^_]+_(.+)\.db$/.exec(name)?.[1] ?? null;
}
