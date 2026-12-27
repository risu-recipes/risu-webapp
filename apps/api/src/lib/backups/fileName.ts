/** File name length is limited (`backupKindOf`) */
const maxVersionLength = 40;

/** backup-2026-12-25T03-00-00-000Z_1.2.0.db: creation time and data version */
export function backupFileName(prefix: string, at: Date, { schema, version }: { schema?: number; version: string | null }): string {
  const stamp = at.toISOString().replaceAll(/[:.]/g, "-");
  // The version is arbitrary build input: no paths or double dots
  const safeVersion = version?.replaceAll(/[^\w.-]/g, "-").replaceAll(/\.{2,}/g, ".").slice(0, maxVersionLength).replace(/\.$/, "");
  return `${prefix}-${stamp}${schema === undefined ? "" : `-v${schema}`}${safeVersion ? `_${safeVersion}` : ""}.db`;
}

export function versionInName(name: string): string | null {
  return /^[^_]+_(.+)\.db$/.exec(name)?.[1] ?? null;
}
