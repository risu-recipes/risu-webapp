import type { Db } from "./connection";
import { existsSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { migrate } from "drizzle-orm/bun-sqlite/migrator";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { backupFileName } from "../lib/backups/fileName";
import { hasRoomFor, spaceOf } from "../lib/storage/freeSpace";
import { copyDatabase, databaseSize } from "./copyDatabase";

export const migrationsFolder = fileURLToPath(new URL("../../drizzle", import.meta.url));

const backupPrefix = "pre-migration";

export interface MigrationOptions {
  /** Normally <data_dir>/backups */
  backupDir: string;
  /** How many safety copies to keep; 0 turns them off */
  keepBackups: number;
  /** App version that last used the database, for the copy's name */
  version?: string | null;
  folder?: string;
  now?: () => Date;
}

export interface MigrationResult {
  pending: number;
  backupFile?: string;
}

/** Running on this database could damage data; the message says what to do */
export class DatabaseRefusedError extends Error {
  /** `newer`: a newer version of the app has migrated it */
  readonly reason: "newer" | "broken" | "no-space";

  constructor(reason: DatabaseRefusedError["reason"], message: string) {
    super(message);
    this.name = "DatabaseRefusedError";
    this.reason = reason;
  }
}

function appliedMigrations(db: Db): { count: number; lastAppliedAt: number } {
  const table = db.$client.query("SELECT name FROM sqlite_master WHERE type = 'table' AND name = '__drizzle_migrations'").get();
  if (!table) {
    return { count: 0, lastAppliedAt: 0 };
  }
  const row = db.$client
    .query("SELECT count(*) AS count, coalesce(max(created_at), 0) AS last FROM __drizzle_migrations")
    .get() as { count: number; last: number };
  return { count: row.count, lastAppliedAt: row.last };
}

/** Whether the app made this database: an empty or foreign one has none of its migrations */
export const isAppDatabase = (db: Db): boolean => appliedMigrations(db).count > 0;

/** How many migrations of the folder the database has not applied yet */
export function pendingMigrations(db: Db, folder = migrationsFolder): number {
  const { lastAppliedAt } = appliedMigrations(db);
  return readMigrationFiles({ migrationsFolder: folder }).filter((migration) => migration.folderMillis > lastAppliedAt).length;
}

const copyName = /^pre-migration-([^_]+)-v(\d+)(?:_.+)?\.db$/;

/** Oldest first. Schema sorts before time: time is wrong if the clock is unset at start */
function safetyCopies(backupDir: string, version?: number): string[] {
  if (!existsSync(backupDir)) {
    return [];
  }
  return readdirSync(backupDir)
    .flatMap((name) => {
      const [, time, schema] = copyName.exec(name) ?? [];
      return time && (version === undefined || Number(schema) === version) ? [{ name, time, schema: Number(schema) }] : [];
    })
    .sort((a, b) => a.schema - b.schema || a.time.localeCompare(b.time))
    .map(({ name }) => join(backupDir, name));
}

/** Deletes the old database's two journal files as well, as SQLite would apply their changes to the copy */
const putBack = (db: Db, copy: string) => `replace ${db.$client.filename} with ${copy}, and delete ${db.$client.filename}-wal and ${db.$client.filename}-shm if they exist`;

/**
 * Refuses a database with newer migrations than this version ships, e.g. after an image rollback. The safety
 * copy made before the upgrade fits this version
 */
export function assertNotNewer(db: Db, backupDir: string, folder = migrationsFolder): void {
  const known = readMigrationFiles({ migrationsFolder: folder });
  const newestKnown = Math.max(0, ...known.map((migration) => migration.folderMillis));
  const { lastAppliedAt } = appliedMigrations(db);
  if (lastAppliedAt <= newestKnown) {
    return;
  }
  const unknown = (db.$client.query("SELECT count(*) AS n FROM __drizzle_migrations WHERE created_at > ?").get(newestKnown) as { n: number }).n;
  const copy = safetyCopies(backupDir, known.length).at(-1);
  const restore = copy
    ? `stop the app, ${putBack(db, `the safety copy ${copy}`)}. It was made before the upgrade. Then start this version again`
    : `stop the app and ${putBack(db, "a copy made before the upgrade")} (the automatic copies are the ${backupPrefix}-*-v${known.length}_*.db files in ${backupDir})`;
  throw new DatabaseRefusedError(
    "newer",
    `The database was migrated by a newer version of the app: it has ${unknown} migration(s) this version does not know, so it will not start on it.\n` +
    `Either run the newer version again, or roll back the data: ${restore}. Changes made since the upgrade are lost with the copy.`
  );
}

/** A copy of the same schema is replaced, so a restart loop does not fill the disk */
function makeSafetyCopy(db: Db, version: number, options: MigrationOptions): string {
  mkdirSync(options.backupDir, { recursive: true });
  const earlier = safetyCopies(options.backupDir, version);
  const needed = databaseSize(db);
  if (!hasRoomFor(needed, spaceOf(options.backupDir), 0)) {
    throw new DatabaseRefusedError(
      "no-space",
      `There is not enough free space in ${options.backupDir} to copy the database before migrating it (${Math.ceil(needed / 1024 / 1024)} MB).\n` +
      "Free some space and start again. Nothing was changed."
    );
  }
  const file = join(options.backupDir, backupFileName(backupPrefix, options.now?.() ?? new Date(), { schema: version, version: options.version ?? null }));
  copyDatabase(db, file);
  for (const copy of earlier.filter((path) => path !== file)) {
    rmSync(copy);
  }
  return file;
}

/** A migration that breaks references is already committed, so every start must check */
function assertReferencesIntact(db: Db, backupDir: string): void {
  const broken = db.$client.query("PRAGMA foreign_key_check").all();
  if (broken.length === 0) {
    return;
  }
  const current = safetyCopies(backupDir, appliedMigrations(db).count);
  const copy = safetyCopies(backupDir).filter((path) => !current.includes(path)).at(-1);
  const way = copy
    ? `The database before migrating is saved at ${copy}: stop the app, ${putBack(db, "it")}, and start the version from before the update.`
    : `Stop the app and ${putBack(db, "a backup from before the update")}.`;
  throw new DatabaseRefusedError("broken", `The database has ${broken.length} broken foreign key reference(s), left by a migration: ${JSON.stringify(broken.slice(0, 5))}.\n${way}`);
}

/**
 * Copies the database first unless it is fresh; older copies beyond `keepBackups` are removed after success.
 * Throws DatabaseRefusedError
 */
export function runMigrations(db: Db, options: MigrationOptions): MigrationResult {
  const folder = options.folder ?? migrationsFolder;
  assertNotNewer(db, options.backupDir, folder);
  const { count } = appliedMigrations(db);
  const pending = pendingMigrations(db, folder);
  if (pending === 0) {
    assertReferencesIntact(db, options.backupDir);
    return { pending };
  }

  const backupFile = count > 0 && options.keepBackups > 0 ? makeSafetyCopy(db, count, options) : undefined;

  // drizzle migrates in one transaction, where PRAGMA foreign_keys is ignored, so it is switched off out here.
  // Otherwise a table rebuild would cascade-delete child rows
  db.$client.run("PRAGMA foreign_keys = OFF");
  try {
    migrate(db, { migrationsFolder: folder });
    assertReferencesIntact(db, options.backupDir);
  } finally {
    db.$client.run("PRAGMA foreign_keys = ON");
  }
  if (backupFile) {
    safetyCopies(options.backupDir).slice(0, -options.keepBackups).forEach((copy) => rmSync(copy));
  }
  return { pending, backupFile };
}
