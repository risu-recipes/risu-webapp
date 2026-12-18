import type { Db } from "./connection";
import { existsSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { migrate } from "drizzle-orm/bun-sqlite/migrator";
import { readMigrationFiles } from "drizzle-orm/migrator";

export const migrationsFolder = fileURLToPath(new URL("../../drizzle", import.meta.url));

const backupPrefix = "pre-migration-";

export interface MigrationOptions {
  /** Where the safety copies go, normally <data_dir>/backups */
  backupDir: string;
  /** How many safety copies to keep; 0 turns them off */
  keepBackups: number;
  folder?: string;
  now?: () => Date;
}

export interface MigrationResult {
  pending: number;
  backupFile?: string;
}

/** The database was migrated by a newer version than this one: running on it could damage data. */
export class DatabaseNewerError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DatabaseNewerError";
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

/** How many migrations of the folder the database has not applied yet */
export function pendingMigrations(db: Db, folder = migrationsFolder): number {
  const { lastAppliedAt } = appliedMigrations(db);
  return readMigrationFiles({ migrationsFolder: folder }).filter((migration) => migration.folderMillis > lastAppliedAt).length;
}

function newestCopyOf(backupDir: string, version: number): string | undefined {
  if (!existsSync(backupDir)) {
    return undefined;
  }
  const name = readdirSync(backupDir)
    .filter((file) => file.startsWith(backupPrefix) && file.endsWith(`-v${version}.db`))
    .sort()
    .at(-1);
  return name ? join(backupDir, name) : undefined;
}

/**
 * Refuses a database that has migrations newer than any this version ships, as after rolling back the image.
 * The error says how to roll back: the safety copy made before the upgrade holds exactly this version's schema.
 */
export function assertNotNewer(db: Db, backupDir: string, folder = migrationsFolder): void {
  const known = readMigrationFiles({ migrationsFolder: folder });
  const newestKnown = Math.max(0, ...known.map((migration) => migration.folderMillis));
  const { lastAppliedAt } = appliedMigrations(db);
  if (lastAppliedAt <= newestKnown) {
    return;
  }
  const unknown = (db.$client.query("SELECT count(*) AS n FROM __drizzle_migrations WHERE created_at > ?").get(newestKnown) as { n: number }).n;
  const copy = newestCopyOf(backupDir, known.length);
  const restore = copy
    ? `stop the app, replace ${db.$client.filename} with the safety copy ${copy}, which was made before the upgrade, and start this version again`
    : `stop the app and replace ${db.$client.filename} with a copy made before the upgrade (the automatic ones are the pre-migration-*-v${known.length}.db files in ${backupDir})`;
  throw new DatabaseNewerError(
    `The database was migrated by a newer version of the app: it has ${unknown} migration(s) this version does not know, so it will not start on it.\n` +
    `Either run the newer version again, or roll back the data: ${restore}. Changes made since the upgrade are lost with the copy.`
  );
}

function pruneBackups(backupDir: string, keep: number): void {
  const copies = readdirSync(backupDir)
    .filter((name) => name.startsWith(backupPrefix) && name.endsWith(".db"))
    .sort();
  for (const name of copies.slice(0, Math.max(0, copies.length - keep))) {
    rmSync(join(backupDir, name));
  }
}

/**
 * Applies pending migrations. When the database already has applied migrations, a copy
 * (VACUUM INTO) is made first, named pre-migration-<time>-v<applied count>.db.
 * A fresh database needs no copy. A database migrated by a newer version is refused (see `assertNotNewer`).
 */
export function runMigrations(db: Db, options: MigrationOptions): MigrationResult {
  const folder = options.folder ?? migrationsFolder;
  assertNotNewer(db, options.backupDir, folder);
  const { count } = appliedMigrations(db);
  const pending = pendingMigrations(db, folder);
  if (pending === 0) {
    return { pending };
  }

  let backupFile: string | undefined;
  if (count > 0 && options.keepBackups > 0) {
    mkdirSync(options.backupDir, { recursive: true });
    const stamp = (options.now?.() ?? new Date()).toISOString().replaceAll(/[:.]/g, "-");
    backupFile = join(options.backupDir, `${backupPrefix}${stamp}-v${count}.db`);
    if (existsSync(backupFile)) {
      rmSync(backupFile);
    }
    db.$client.run("VACUUM INTO ?", [backupFile]);
    pruneBackups(options.backupDir, options.keepBackups);
  }

  // drizzle runs all migrations in one transaction, where SQLite ignores PRAGMA foreign_keys. A table
  // rebuild (DROP TABLE + rename) would then cascade-delete child rows, so the switch happens out here.
  db.$client.run("PRAGMA foreign_keys = OFF");
  try {
    migrate(db, { migrationsFolder: folder });
    const broken = db.$client.query("PRAGMA foreign_key_check").all();
    if (broken.length > 0) {
      // The migrations are committed by now, so the next start does not repeat this; the copy is the way back
      const copy = backupFile ? `The database before migrating is saved at ${backupFile}.` : "No safety copy was made.";
      throw new Error(`Migrations left ${broken.length} broken foreign key reference(s): ${JSON.stringify(broken.slice(0, 5))}. ${copy}`);
    }
  } finally {
    db.$client.run("PRAGMA foreign_keys = ON");
  }
  return { pending, backupFile };
}
