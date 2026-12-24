import type { Db } from "./connection";
import { existsSync, mkdirSync, readdirSync, renameSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";

const partialSuffix = ".tmp";

/** How large a copy of the database gets at most */
export function databaseSize(db: Db): number {
  const { page_count: pages } = db.$client.query("PRAGMA page_count").get() as { page_count: number };
  const { page_size: pageSize } = db.$client.query("PRAGMA page_size").get() as { page_size: number };
  return pages * pageSize;
}

/** What a copy left behind that failed or was cut off, and the journal SQLite writes next to it */
function removePartialCopies(dir: string): void {
  for (const name of readdirSync(dir)) {
    if (name.endsWith(`.db${partialSuffix}`) || name.endsWith(`.db${partialSuffix}-journal`)) {
      rmSync(join(dir, name), { force: true });
    }
  }
}

/**
 * Writes a consistent copy of the database to `file` (VACUUM INTO, safe while the app writes; it blocks until it is
 * done). It has another name until it is complete, so a file under its final name is always a whole copy.
 */
export function copyDatabase(db: Db, file: string): void {
  const dir = dirname(file);
  mkdirSync(dir, { recursive: true });
  removePartialCopies(dir);
  const partial = `${file}${partialSuffix}`;
  try {
    db.$client.run("VACUUM INTO ?", [partial]);
    renameSync(partial, file);
  } finally {
    if (existsSync(dir)) {
      removePartialCopies(dir);
    }
  }
}
