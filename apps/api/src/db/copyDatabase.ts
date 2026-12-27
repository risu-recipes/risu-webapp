import type { Db } from "./connection";
import { existsSync, mkdirSync, readdirSync, renameSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";

const partialSuffix = ".tmp";

/** Upper bound for a copy's size */
export function databaseSize(db: Db): number {
  const { page_count: pages } = db.$client.query("PRAGMA page_count").get() as { page_count: number };
  const { page_size: pageSize } = db.$client.query("PRAGMA page_size").get() as { page_size: number };
  return pages * pageSize;
}

function removePartialCopies(dir: string): void {
  for (const name of readdirSync(dir)) {
    if (name.endsWith(`.db${partialSuffix}`) || name.endsWith(`.db${partialSuffix}-journal`)) {
      rmSync(join(dir, name), { force: true });
    }
  }
}

/**
 * VACUUM INTO: consistent, safe during writes, blocking. Temporary name until complete, so the final name is
 * always whole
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
