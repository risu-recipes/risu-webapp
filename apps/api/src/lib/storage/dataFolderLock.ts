import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { Database } from "bun:sqlite";

export const lockFileName = "risu.lock";

/** Another server holds the data folder */
export class DataFolderInUseError extends Error {
  constructor(dataDir: string) {
    super(`Another Risu server is using the data folder ${dataDir}. Only one may run on a data folder: stop the other one first.`);
    this.name = "DataFolderInUseError";
  }
}

// Kept here as well, so the handle (and with it the lock) lives as long as the process
const held = new Set<Database>();

function isBusy(error: unknown): boolean {
  return error instanceof Error && "code" in error && typeof error.code === "string" && error.code.startsWith("SQLITE_BUSY");
}

/**
 * A write lock on an empty SQLite file, since two servers on one folder corrupt each other's work. The system
 * holds it, also across containers, and nothing stale survives a kill.
 */
export function lockDataFolder(dataDir: string): { release: () => void } {
  mkdirSync(dataDir, { recursive: true });
  const lock = new Database(join(dataDir, lockFileName), { create: true });
  try {
    lock.run("PRAGMA busy_timeout = 0");
    lock.run("BEGIN EXCLUSIVE");
  } catch (error) {
    lock.close();
    throw isBusy(error) ? new DataFolderInUseError(dataDir) : error;
  }
  held.add(lock);
  return {
    release: () => {
      if (held.delete(lock)) {
        lock.close();
      }
    },
  };
}
