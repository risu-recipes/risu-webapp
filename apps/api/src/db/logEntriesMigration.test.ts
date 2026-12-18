import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { insertRow, migrationsBefore } from "../test/migrationsBefore";
import { closeDatabase, openDatabase } from "./connection";
import { runMigrations } from "./migrate";

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "risu-log-entries-"));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

const options = { backupDir: join(tmpdir(), "unused"), keepBackups: 0 };

describe("the migration that adds the log entries", () => {
  it("adds an empty table with its indexes and leaves the existing data alone", () => {
    const db = openDatabase(join(dir, "risu.db"));
    runMigrations(db, { ...options, folder: migrationsBefore(dir, "_log_entries") });
    insertRow(db, "user", { id: "u1", name: "Ann", email: "ann@example.com", username: "ann" });
    const before = db.$client.query("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'log_entries'").get();
    runMigrations(db, options);
    const columns = (db.$client.query("SELECT name FROM pragma_table_info('log_entries')").all() as Array<{ name: string }>).map((column) => column.name);
    const indexes = (db.$client.query("SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'log_entries' AND name NOT LIKE 'sqlite_%' ORDER BY name").all() as Array<{ name: string }>).map((index) => index.name);
    const rows = db.$client.query("SELECT count(*) AS n FROM log_entries").get();
    const users = db.$client.query("SELECT id, username FROM user").all();
    db.$client.run("INSERT INTO log_entries (time, level, area, message, fields) VALUES (1, 'info', 'startup', 'Starting', '{}')");
    const id = (db.$client.query("SELECT id FROM log_entries").get() as { id: number }).id;
    closeDatabase(db);
    expect(before).toBeNull();
    expect(columns).toEqual(["id", "time", "level", "area", "message", "fields"]);
    expect(indexes).toEqual(["log_entries_area_idx", "log_entries_level_idx", "log_entries_time_idx"]);
    expect(rows).toEqual({ n: 0 });
    expect(users).toEqual([{ id: "u1", username: "ann" }]);
    expect(id).toBe(1);
  });
});
