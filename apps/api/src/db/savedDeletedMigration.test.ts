import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { insertRow, migrationsBefore } from "../test/migrationsBefore";
import { closeDatabase, openDatabase } from "./connection";
import { runMigrations } from "./migrate";

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "risu-saved-deleted-"));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

const options = { backupDir: join(tmpdir(), "unused"), keepBackups: 0 };

describe("the migration that marks saved entries of deleted recipes", () => {
  it("marks the entries whose recipe is already gone, and only those", () => {
    const db = openDatabase(join(dir, "risu.db"));
    runMigrations(db, { ...options, folder: migrationsBefore(dir, "_saved_recipe_deleted") });
    db.$client.run("INSERT INTO user (id, name, email, username, created_at, updated_at) VALUES ('u1', 'Ann', 'ann@example.com', 'ann', 0, 0)");
    db.$client.run("INSERT INTO user (id, name, email, username, created_at, updated_at) VALUES ('u2', 'Ben', 'ben@example.com', 'ben', 0, 0)");
    insertRow(db, "recipes", { id: "kept", owner_id: "u1", title: "Kept", visibility: "public", amounts_to: "{}", ingredient_categories: "[]", step_categories: "[]", sources: "[]" });
    for (const recipeId of ["kept", "gone"]) {
      db.$client.run("INSERT INTO saved_recipes (user_id, recipe_id, owner_id, title, owner_name, saved_at) VALUES ('u2', ?, 'u1', 'Soup', 'Ann', 0)", [recipeId]);
    }
    const before = Date.now();
    runMigrations(db, options);
    const rows = db.$client.query("SELECT recipe_id, recipe_deleted_at FROM saved_recipes ORDER BY recipe_id").all() as Array<{ recipe_id: string; recipe_deleted_at: number | null }>;
    closeDatabase(db);
    expect(rows[1]).toEqual({ recipe_id: "kept", recipe_deleted_at: null });
    expect(rows[0]!.recipe_id).toBe("gone");
    expect(rows[0]!.recipe_deleted_at).toBeGreaterThanOrEqual(before - 1000);
    expect(rows[0]!.recipe_deleted_at).toBeLessThanOrEqual(Date.now() + 1000);
  });
});
