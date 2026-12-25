import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { insertRow, migrationsBefore } from "../test/migrationsBefore";
import { closeDatabase, openDatabase } from "./connection";
import { runMigrations } from "./migrate";

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "risu-recipe-create-id-"));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

const options = { backupDir: join(tmpdir(), "unused"), keepBackups: 0 };

describe("the migration that adds the create id of recipes and drops the household of the cooking history", () => {
  it("keeps every recipe, its search entry and its history", () => {
    const db = openDatabase(join(dir, "risu.db"));
    runMigrations(db, { ...options, folder: migrationsBefore(dir, "_recipe_create_id") });
    const all = (query: string) => db.$client.query(query).all() as Record<string, unknown>[];
    insertRow(db, "user", { id: "u1", name: "Ann", email: "ann@example.com", username: "ann" });
    // Two recipes of one owner: without a create id they do not count as the same
    for (const id of ["r1", "r2"]) {
      insertRow(db, "recipes", { id, owner_id: "u1", title: `Soup ${id}`, visibility: "private", amounts_to: "{}", ingredient_categories: "[]", step_categories: "[]", sources: "[]", created_at: 5, updated_at: 7 });
    }
    insertRow(db, "cooked_events", { id: "c1", user_id: "u1", recipe_id: "r1", household_id: "h1", cooked_at: 11, created_at: 12 });
    insertRow(db, "cooked_events", { id: "c2", user_id: "u1", recipe_id: "r2", cooked_at: 21, created_at: 22 });
    const recipes = all("SELECT * FROM recipes ORDER BY id");
    const found = all("SELECT rowid FROM recipe_search WHERE recipe_search MATCH 'soup'");
    runMigrations(db, options);
    const result = {
      recipes: all("SELECT * FROM recipes ORDER BY id"),
      found: all("SELECT rowid FROM recipe_search WHERE recipe_search MATCH 'soup'"),
      cooked: all("SELECT * FROM cooked_events ORDER BY id"),
    };
    closeDatabase(db);
    expect(recipes).toHaveLength(2);
    expect(found).toHaveLength(2);
    expect(result).toEqual({
      recipes: recipes.map((recipe) => ({ ...recipe, create_id: null, based_on_peer_key: null })),
      found,
      cooked: [
        { id: "c1", user_id: "u1", recipe_id: "r1", cooked_at: 11, created_at: 12 },
        { id: "c2", user_id: "u1", recipe_id: "r2", cooked_at: 21, created_at: 22 },
      ],
    });
  });
});
