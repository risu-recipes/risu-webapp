import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { closeDatabase, openDatabase } from "./connection";
import { DatabaseRefusedError, migrationsFolder, runMigrations } from "./migrate";

let dir: string;
let backupDir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "risu-migrate-"));
  backupDir = join(dir, "backups");
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

/** A copy of the real migrations folder with `extra` more migrations on top */
function folderWithExtra(extra: number): string {
  const folder = join(dir, `migrations-${extra}`);
  cpSync(migrationsFolder, folder, { recursive: true });
  const journalPath = join(folder, "meta", "_journal.json");
  const journal = JSON.parse(readFileSync(journalPath, "utf8"));
  const last = journal.entries.at(-1);
  for (let i = 1; i <= extra; i++) {
    const idx = last.idx + i;
    const tag = `${String(idx).padStart(4, "0")}_extra${i}`;
    writeFileSync(join(folder, `${tag}.sql`), `CREATE TABLE extra${i} (id integer PRIMARY KEY);\n`);
    journal.entries.push({ ...last, idx, tag, when: last.when + i * 1000 });
  }
  writeFileSync(journalPath, JSON.stringify(journal));
  return folder;
}

/** A copy of the real migrations folder with the given SQL files on top (statements split like drizzle-kit does) */
function folderWithSql(name: string, files: string[][]): string {
  const folder = join(dir, name);
  cpSync(migrationsFolder, folder, { recursive: true });
  const journalPath = join(folder, "meta", "_journal.json");
  const journal = JSON.parse(readFileSync(journalPath, "utf8"));
  const last = journal.entries.at(-1);
  files.forEach((statements, i) => {
    const idx = last.idx + i + 1;
    const tag = `${String(idx).padStart(4, "0")}_${name}${i}`;
    writeFileSync(join(folder, `${tag}.sql`), statements.join("\n--> statement-breakpoint\n"));
    journal.entries.push({ ...last, idx, tag, when: last.when + (i + 1) * 1000 });
  });
  writeFileSync(journalPath, JSON.stringify(journal));
  return folder;
}

function tables(db: ReturnType<typeof openDatabase>): string[] {
  return (db.$client.query("SELECT name FROM sqlite_master WHERE type = 'table'").all() as Array<{ name: string }>).map((row) => row.name);
}

const options = (extra: Partial<Parameters<typeof runMigrations>[1]> = {}) => ({ backupDir, keepBackups: 5, ...extra });

describe("runMigrations", () => {
  it("applies all migrations to a fresh database without making a copy", () => {
    const db = openDatabase(join(dir, "risu.db"));
    const result = runMigrations(db, options());
    expect(result.pending).toBeGreaterThan(0);
    expect(result.backupFile).toBeUndefined();
    expect(tables(db)).toContain("images");
    expect(existsSync(backupDir)).toBe(false);
    closeDatabase(db);
  });

  it("does nothing, and makes no copy, when nothing is pending", () => {
    const db = openDatabase(join(dir, "risu.db"));
    runMigrations(db, options());
    const second = runMigrations(db, options());
    expect(second).toEqual({ pending: 0 });
    expect(existsSync(backupDir)).toBe(false);
    closeDatabase(db);
  });

  it("copies an existing database before applying a new migration", () => {
    const db = openDatabase(join(dir, "risu.db"));
    runMigrations(db, options());
    db.$client.run("INSERT INTO images (id, owner_type, owner_id, kind, path, size_bytes, updated_at) VALUES ('a', 'recipe', 'r1', 'cover', 'recipes/r1/cover.webp', 10, 1)");

    const result = runMigrations(db, options({ folder: folderWithExtra(1) }));
    expect(result.pending).toBe(1);
    expect(tables(db)).toContain("extra1");

    const copy = openDatabase(result.backupFile!);
    // The copy is named after the schema version it holds, the number of migrations before the new one
    const applied = JSON.parse(readFileSync(join(migrationsFolder, "meta", "_journal.json"), "utf8")).entries.length;
    expect(result.backupFile).toMatch(new RegExp(`pre-migration-.*-v${applied}\\.db$`));
    expect(tables(copy)).not.toContain("extra1");
    expect((copy.$client.query("SELECT count(*) AS n FROM images").get() as { n: number }).n).toBe(1);
    closeDatabase(copy);
    closeDatabase(db);
  });

  it("keeps child rows when a later migration rebuilds their parent table", () => {
    const db = openDatabase(join(dir, "risu.db"));
    const create = [
      "CREATE TABLE parent (id integer PRIMARY KEY, name text)",
      "CREATE TABLE child (id integer PRIMARY KEY, parent_id integer NOT NULL REFERENCES parent(id) ON DELETE CASCADE)",
    ];
    runMigrations(db, options({ folder: folderWithSql("fk", [create]) }));
    db.$client.run("INSERT INTO parent VALUES (1, 'a')");
    db.$client.run("INSERT INTO child VALUES (1, 1)");

    // What drizzle-kit writes when a column change needs a table rebuild
    const rebuild = [
      "PRAGMA foreign_keys=OFF",
      "CREATE TABLE __new_parent (id integer PRIMARY KEY, name text NOT NULL DEFAULT '')",
      "INSERT INTO __new_parent SELECT id, coalesce(name, '') FROM parent",
      "DROP TABLE parent",
      "ALTER TABLE __new_parent RENAME TO parent",
      "PRAGMA foreign_keys=ON",
    ];
    runMigrations(db, options({ folder: folderWithSql("fk", [create, rebuild]) }));
    expect((db.$client.query("SELECT count(*) AS n FROM child").get() as { n: number }).n).toBe(1);
    expect((db.$client.query("PRAGMA foreign_keys").get() as { foreign_keys: number }).foreign_keys).toBe(1);
    closeDatabase(db);
  });

  it("keeps only the newest copies", () => {
    const db = openDatabase(join(dir, "risu.db"));
    runMigrations(db, options());
    for (let extra = 1; extra <= 3; extra++) {
      const when = new Date(Date.UTC(2026, 0, extra));
      runMigrations(db, options({ folder: folderWithExtra(extra), keepBackups: 2, now: () => when }));
    }
    const copies = readdirSync(backupDir).sort();
    expect(copies).toHaveLength(2);
    expect(copies[0]).toContain("2026-01-02");
    expect(copies[1]).toContain("2026-01-03");
    closeDatabase(db);
  });

  it("keeps the copy it just made when the clock is behind the older ones", () => {
    const db = openDatabase(join(dir, "risu.db"));
    runMigrations(db, options());
    runMigrations(db, options({ folder: folderWithExtra(1), keepBackups: 1, now: () => new Date("2026-12-01T00:00:00Z") }));
    const { backupFile } = runMigrations(db, options({ folder: folderWithExtra(2), keepBackups: 1, now: () => new Date("2026-01-01T00:00:00Z") }));
    expect(readdirSync(backupDir).map((name) => join(backupDir, name))).toEqual([backupFile!]);
    closeDatabase(db);
  });

  it("makes no copy when keeping copies is turned off", () => {
    const db = openDatabase(join(dir, "risu.db"));
    runMigrations(db, options());
    const result = runMigrations(db, options({ folder: folderWithExtra(1), keepBackups: 0 }));
    expect(result.backupFile).toBeUndefined();
    expect(tables(db)).toContain("extra1");
    closeDatabase(db);
  });

  it("names the safety copy when the foreign key check fails after migrating", () => {
    const db = openDatabase(join(dir, "risu.db"));
    const create = [
      "CREATE TABLE parent (id integer PRIMARY KEY)",
      "CREATE TABLE child (id integer PRIMARY KEY, parent_id integer NOT NULL REFERENCES parent(id) ON DELETE CASCADE)",
    ];
    runMigrations(db, options({ folder: folderWithSql("broken", [create]) }));
    db.$client.run("INSERT INTO parent VALUES (1)");
    db.$client.run("INSERT INTO child VALUES (1, 1)");

    const when = new Date(Date.UTC(2026, 4, 1));
    const copy = join(backupDir, `pre-migration-${when.toISOString().replaceAll(/[:.]/g, "-")}-v${journalLength() + 1}.db`);
    expect(() => runMigrations(db, options({ folder: folderWithSql("broken", [create, ["DELETE FROM parent"]]), now: () => when }))).toThrow(
      `The database before migrating is saved at ${copy}: stop the app`
    );
    expect(existsSync(copy)).toBe(true);
    // The migrations are committed: a restart (Docker makes one by itself) finds nothing pending and must refuse as well
    let failure: unknown;
    try {
      runMigrations(db, options({ folder: join(dir, "broken") }));
    } catch (error) {
      failure = error;
    }
    expect(failure).toBeInstanceOf(DatabaseRefusedError);
    expect((failure as Error).message).toContain(copy);
    closeDatabase(db);
  });

  it("keeps the copies of earlier updates, and one of its own, when an update fails over and over", () => {
    const db = openDatabase(join(dir, "risu.db"));
    const at = (day: number) => () => new Date(Date.UTC(2026, 0, day));
    runMigrations(db, options());
    runMigrations(db, options({ folder: folderWithSql("update", [["CREATE TABLE one (id integer)"]]), keepBackups: 2, now: at(1) }));
    const failing = folderWithSql("update", [["CREATE TABLE one (id integer)"], ["CREATE TABLE two (id integer)", "INSERT INTO nowhere VALUES (1)"]]);
    for (const day of [2, 3, 4]) {
      expect(() => runMigrations(db, options({ folder: failing, keepBackups: 2, now: at(day) }))).toThrow();
    }
    expect(tables(db)).not.toContain("two");
    const copies = readdirSync(backupDir).sort();
    expect(copies).toHaveLength(2);
    expect(copies[0]).toContain("2026-01-01");
    expect(copies[1]).toContain("2026-01-04");
    closeDatabase(db);
  });
});

function journalLength(): number {
  return JSON.parse(readFileSync(join(migrationsFolder, "meta", "_journal.json"), "utf8")).entries.length;
}

describe("a database migrated by a newer version", () => {
  it("is refused, and left as it is", () => {
    const file = join(dir, "risu.db");
    const db = openDatabase(file);
    runMigrations(db, options({ folder: folderWithExtra(2), keepBackups: 0 }));

    let failure: unknown;
    try {
      runMigrations(db, options());
    } catch (error) {
      failure = error;
    }
    expect(failure).toBeInstanceOf(DatabaseRefusedError);
    const message = (failure as Error).message;
    expect(message).toContain("2 migration(s) this version does not know");
    expect(message).toContain("run the newer version again");
    expect(message).toContain(`replace ${file} with a copy made before the upgrade`);
    expect(message).toContain(`pre-migration-*-v${journalLength()}_*.db files in ${backupDir}`);
    expect(tables(db)).toContain("extra2");
    expect(existsSync(backupDir)).toBe(false);
    closeDatabase(db);
  });

  it("points to the safety copy that holds this version's schema", () => {
    const db = openDatabase(join(dir, "risu.db"));
    runMigrations(db, options());
    const upgrade = runMigrations(db, options({ folder: folderWithExtra(1) }));
    expect(upgrade.backupFile).toBeDefined();

    expect(() => runMigrations(db, options())).toThrow(`with the safety copy ${upgrade.backupFile}, `);
    closeDatabase(db);
  });

  it("starts as before on a database this version knows completely", () => {
    const db = openDatabase(join(dir, "risu.db"));
    runMigrations(db, options());
    expect(runMigrations(db, options())).toEqual({ pending: 0 });
    closeDatabase(db);
  });
});
