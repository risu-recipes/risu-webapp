import type { Db } from "../db/connection";
import { cpSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { migrationsFolder } from "../db/migrate";

/** A copy of the real migrations in `dir`, up to and not including the one whose tag ends with `tagSuffix` */
export function migrationsBefore(dir: string, tagSuffix: string): string {
  const folder = join(dir, `before${tagSuffix}`);
  cpSync(migrationsFolder, folder, { recursive: true });
  const journalPath = join(folder, "meta", "_journal.json");
  const journal = JSON.parse(readFileSync(journalPath, "utf8")) as { entries: Array<{ tag: string }> };
  const at = journal.entries.findIndex((entry) => entry.tag.endsWith(tagSuffix));
  if (at < 0) {
    throw new Error(`No migration ends with ${tagSuffix}`);
  }
  journal.entries = journal.entries.slice(0, at);
  writeFileSync(journalPath, JSON.stringify(journal));
  return folder;
}

/** Inserts a row with `values`, filling the other required columns with empty text or 0, whatever the table looks like at that point */
export function insertRow(db: Db, table: string, values: Record<string, string | number>): void {
  const columns = db.$client.query(`SELECT name, type, "notnull" AS required, dflt_value AS fallback FROM pragma_table_info('${table}')`).all() as Array<{ name: string; type: string; required: number; fallback: string | null }>;
  const row: Record<string, string | number> = {};
  for (const column of columns) {
    if (column.required && column.fallback === null) {
      row[column.name] = column.type.toLowerCase() === "integer" ? 0 : "";
    }
  }
  Object.assign(row, values);
  const names = Object.keys(row);
  db.$client.run(`INSERT INTO ${table} (${names.join(", ")}) VALUES (${names.map(() => "?").join(", ")})`, Object.values(row));
}
