import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { insertRow, migrationsBefore } from "../test/migrationsBefore";
import { closeDatabase, openDatabase } from "./connection";
import { runMigrations } from "./migrate";

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "risu-plan-entry-ids-"));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

const options = { backupDir: join(tmpdir(), "unused"), keepBackups: 0 };

describe("the migration that records which plan entries a shopping list group counted", () => {
  it("gives groups already on a list no counted entries", () => {
    const db = openDatabase(join(dir, "risu.db"));
    runMigrations(db, { ...options, folder: migrationsBefore(dir, "_shopping_plan_entry_ids") });
    insertRow(db, "shopping_lists", { id: "l1", owner_type: "user", owner_id: "u1", version: 0, created_at: 1 });
    insertRow(db, "shopping_list_recipes", { id: "g1", list_id: "l1", recipe_title: "Bread", amount_multiplier: 1, amounts_to: "{\"amount\":4,\"unit\":\"servings\"}", position: 0, added_at: 1 });
    runMigrations(db, options);
    const row = db.$client.query("SELECT plan_entry_ids FROM shopping_list_recipes WHERE id = 'g1'").get() as { plan_entry_ids: string };
    closeDatabase(db);
    expect(row.plan_entry_ids).toBe("[]");
  });
});
