import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { insertRow, migrationsBefore } from "../test/migrationsBefore";
import { closeDatabase, openDatabase } from "./connection";
import { runMigrations } from "./migrate";

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "risu-show-past-days-"));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

const options = { backupDir: join(tmpdir(), "unused"), keepBackups: 0 };

describe("the migration that adds the show past days setting to meal plans", () => {
  it("keeps existing plans as they were and hides past days in them", () => {
    const db = openDatabase(join(dir, "risu.db"));
    runMigrations(db, { ...options, folder: migrationsBefore(dir, "_meal_plan_show_past_days") });
    insertRow(db, "meal_plans", { id: "p1", owner_type: "user", owner_id: "u1", fill_days: 5 });
    runMigrations(db, options);
    const row = db.$client.query("SELECT fill_days, show_past_days FROM meal_plans WHERE id = 'p1'").get() as { fill_days: number; show_past_days: number };
    closeDatabase(db);
    expect(row).toEqual({ fill_days: 5, show_past_days: 0 });
  });
});
