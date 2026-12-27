import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { insertRow, migrationsBefore } from "../test/migrationsBefore";
import { closeDatabase, openDatabase } from "./connection";
import { runMigrations } from "./migrate";

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "risu-drop-show-past-days-"));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

const options = { backupDir: join(tmpdir(), "unused"), keepBackups: 0 };

describe("the migration that drops the show past days setting of meal plans", () => {
  it("keeps the plans with their other settings and their meals", () => {
    const db = openDatabase(join(dir, "risu.db"));
    runMigrations(db, { ...options, folder: migrationsBefore(dir, "_drop_show_past_days") });
    insertRow(db, "meal_plans", { id: "p1", owner_type: "user", owner_id: "u1", fill_days: 5, show_past_days: 1 });
    insertRow(db, "meal_plan_slots", { id: "s1", plan_id: "p1", name: "Dinner" });
    runMigrations(db, options);
    const plan = db.$client.query("SELECT * FROM meal_plans WHERE id = 'p1'").get() as Record<string, unknown>;
    const slots = db.$client.query("SELECT id FROM meal_plan_slots").all();
    closeDatabase(db);
    expect(plan).toMatchObject({ owner_id: "u1", fill_days: 5 });
    expect(plan).not.toHaveProperty("show_past_days");
    expect(slots).toEqual([{ id: "s1" }]);
  });
});
