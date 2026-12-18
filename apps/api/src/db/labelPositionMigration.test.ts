import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { insertRow, migrationsBefore } from "../test/migrationsBefore";
import { closeDatabase, openDatabase } from "./connection";
import { runMigrations } from "./migrate";

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "risu-label-position-"));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

const options = { backupDir: join(tmpdir(), "unused"), keepBackups: 0 };

describe("the migration that drops the label order", () => {
  it("keeps every label and everyone's labels on recipes", () => {
    const db = openDatabase(join(dir, "risu.db"));
    runMigrations(db, { ...options, folder: migrationsBefore(dir, "_drop_label_position") });
    insertRow(db, "user", { id: "u1", name: "Ann", email: "ann@example.com", username: "ann" });
    insertRow(db, "recipes", { id: "r1", owner_id: "u1", title: "Soup", visibility: "private", amounts_to: "{}", ingredient_categories: "[]", step_categories: "[]", sources: "[]" });
    insertRow(db, "labels", { id: "l1", key: "new", text: "New", color: "mint", icon: "sparkles", position: 1 });
    insertRow(db, "labels", { id: "l2", text: "Quick", color: "coral", icon: "flag", position: 0 });
    db.$client.run("INSERT INTO user_recipe_labels (user_id, recipe_id, label_id) VALUES ('u1', 'r1', 'l2')");
    runMigrations(db, options);
    const columns = (db.$client.query("SELECT name FROM pragma_table_info('labels')").all() as Array<{ name: string }>).map((column) => column.name);
    const rows = db.$client.query("SELECT id, key, text, color, icon FROM labels ORDER BY id").all();
    const assigned = db.$client.query("SELECT label_id FROM user_recipe_labels").all();
    closeDatabase(db);
    expect(columns).not.toContain("position");
    expect(rows).toEqual([
      { id: "l1", key: "new", text: "New", color: "mint", icon: "sparkles" },
      { id: "l2", key: null, text: "Quick", color: "coral", icon: "flag" },
    ]);
    expect(assigned).toEqual([{ label_id: "l2" }]);
  });
});
