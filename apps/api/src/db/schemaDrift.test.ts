import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { closeDatabase, openDatabase } from "./connection";
import { migrationsFolder, runMigrations } from "./migrate";

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "risu-drift-"));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

const apiDir = fileURLToPath(new URL("../..", import.meta.url));

interface Snapshot {
  tables: Record<string, { columns: Record<string, unknown>; indexes: Record<string, unknown> }>;
}

function latestSnapshot(): Snapshot {
  const journal = JSON.parse(readFileSync(join(migrationsFolder, "meta", "_journal.json"), "utf8")) as { entries: Array<{ idx: number }> };
  const last = String(journal.entries.at(-1)!.idx).padStart(4, "0");
  return JSON.parse(readFileSync(join(migrationsFolder, "meta", `${last}_snapshot.json`), "utf8"));
}

function migratedDatabase() {
  const db = openDatabase(join(dir, "risu.db"));
  runMigrations(db, { backupDir: join(dir, "backups"), keepBackups: 0 });
  return db;
}

describe("the migrations", () => {
  it("match the schema: drizzle-kit has nothing to generate (run `pnpm db:generate` after a schema change)", () => {
    cpSync(migrationsFolder, join(dir, "out"), { recursive: true });
    writeFileSync(
      join(dir, "drizzle.config.ts"),
      `export default { schema: ${JSON.stringify(join(apiDir, "src/db/schema"))}, out: "./out", dialect: "sqlite" };\n`
    );
    const before = readdirSync(join(dir, "out")).toSorted();
    const run = Bun.spawnSync([join(apiDir, "node_modules/.bin/drizzle-kit"), "generate", "--config", "drizzle.config.ts"], { cwd: dir });
    const output = `${run.stdout.toString()}${run.stderr.toString()}`;
    expect(run.exitCode, output).toBe(0);
    expect(output).toContain("No schema changes");
    expect(readdirSync(join(dir, "out")).toSorted()).toEqual(before);
  }, 30_000);

  it("build the tables, columns and indexes of the latest snapshot", () => {
    const db = migratedDatabase();
    try {
      const snapshot = latestSnapshot();
      const query = <T>(sql: string, ...params: string[]) => db.$client.query(sql).all(...params) as T[];
      // Drizzle's own bookkeeping and the hand-written full-text indexes (with their shadow tables) are not in the snapshot
      const tables = query<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '__drizzle%' AND name NOT LIKE 'recipe_search%' AND name NOT LIKE 'peer_recipe_search%'").map((row) => row.name);
      expect(tables.toSorted()).toEqual(Object.keys(snapshot.tables).toSorted());
      for (const [name, table] of Object.entries(snapshot.tables)) {
        const columns = query<{ name: string }>("SELECT name FROM pragma_table_info(?)", name).map((row) => row.name);
        expect({ name, columns: columns.toSorted() }).toEqual({ name, columns: Object.keys(table.columns).toSorted() });
        const indexes = query<{ name: string }>("SELECT name FROM pragma_index_list(?) WHERE origin = 'c'", name).map((row) => row.name);
        expect({ name, indexes: indexes.toSorted() }).toEqual({ name, indexes: Object.keys(table.indexes).toSorted() });
      }
    } finally {
      closeDatabase(db);
    }
  });

  it("create the full-text search tables and the triggers that keep them current, which drizzle does not know of", () => {
    const db = migratedDatabase();
    try {
      const objects = db.$client.query("SELECT type, name FROM sqlite_master WHERE name IN ('recipe_search', 'recipe_search_rows', 'peer_recipe_search') OR type = 'trigger' ORDER BY name").all();
      expect(objects).toEqual([
        { type: "trigger", name: "categories_search_update" },
        { type: "table", name: "peer_recipe_search" },
        { type: "trigger", name: "peer_recipes_search_delete" },
        { type: "trigger", name: "peer_recipes_search_insert" },
        { type: "trigger", name: "peer_recipes_search_update" },
        { type: "trigger", name: "recipe_categories_search_delete" },
        { type: "trigger", name: "recipe_categories_search_insert" },
        { type: "table", name: "recipe_search" },
        { type: "table", name: "recipe_search_rows" },
        { type: "trigger", name: "recipes_search_delete" },
        { type: "trigger", name: "recipes_search_insert" },
        { type: "trigger", name: "recipes_search_update" },
      ]);
    } finally {
      closeDatabase(db);
    }
  });
});
