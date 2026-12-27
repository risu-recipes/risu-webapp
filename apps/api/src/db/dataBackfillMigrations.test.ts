import type { Db } from "./connection";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createFoodMatcher } from "@risu/shared/foods/matcher";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { builtInFoods } from "../lib/foods/builtInFoods";
import { refreshRecipeFoods } from "../lib/foods/recipeFoods";
import { insertRow, migrationsBefore } from "../test/migrationsBefore";
import { closeDatabase, openDatabase } from "./connection";
import { runMigrations } from "./migrate";

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "risu-backfill-"));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

const options = { backupDir: join(tmpdir(), "unused"), keepBackups: 0 };

function migratedBefore(tagSuffix: string): Db {
  const db = openDatabase(join(dir, "risu.db"));
  runMigrations(db, { ...options, folder: migrationsBefore(dir, tagSuffix) });
  insertRow(db, "user", { id: "u1", name: "Ann", email: "ann@example.com" });
  return db;
}

function planWithEntries(db: Db, entries: Array<Record<string, string | number>>): void {
  insertRow(db, "meal_plans", { id: "p1", owner_type: "user", owner_id: "u1", created_at: 1 });
  insertRow(db, "meal_plan_slots", { id: "s1", plan_id: "p1", name: "Dinner", position: 0 });
  entries.forEach((entry, index) => insertRow(db, "meal_plan_entries", { plan_id: "p1", slot_id: "s1", date: `2026-01-0${index + 1}`, ...entry }));
}

describe("the migration that adds the recipe search", () => {
  it("finds a recipe that existed before by its title, description and ingredient names", () => {
    const db = migratedBefore("_recipe_search");
    const ingredients = JSON.stringify([{ name: "", ingredients: [{ name: "Pumpkin" }, { name: "Ginger" }] }]);
    insertRow(db, "recipes", { id: "r1", owner_id: "u1", title: "Autumn soup", description: "Warming and creamy", visibility: "private", ingredient_categories: ingredients, step_categories: "[]" });
    runMigrations(db, options);
    const find = (query: string) => (db.$client.query("SELECT recipe_id FROM recipe_search WHERE recipe_search MATCH ?").all(query) as Array<{ recipe_id: string }>).map((row) => row.recipe_id);
    const found = ["autumn", "creamy", "pumpkin", "ginger", "pump*"].map(find);
    const missing = find("carrot");
    closeDatabase(db);
    expect(found).toEqual([["r1"], ["r1"], ["r1"], ["r1"], ["r1"]]);
    expect(missing).toEqual([]);
  });
});

describe("the migration that gives each recipe a known row in the search index", () => {
  it("keeps a recipe from before findable, and follows its changes and its end", () => {
    const db = migratedBefore("_search_rows");
    const recipe = { owner_id: "u1", description: "", visibility: "private", ingredient_categories: "[]", step_categories: "[]" };
    insertRow(db, "recipes", { ...recipe, id: "r1", title: "Autumn soup" });
    insertRow(db, "recipes", { ...recipe, id: "r2", title: "Winter soup" });
    runMigrations(db, options);
    const find = (query: string) => (db.$client.query("SELECT recipe_id FROM recipe_search WHERE recipe_search MATCH ? ORDER BY recipe_id").all(query) as Array<{ recipe_id: string }>).map((row) => row.recipe_id);
    const count = (table: string) => (db.$client.query(`SELECT count(*) AS n FROM ${table}`).get() as { n: number }).n;
    const before = find("soup");
    db.$client.run("UPDATE recipes SET title = 'Autumn stew' WHERE id = 'r1'");
    const renamed = [find("soup"), find("stew")];
    db.$client.run("DELETE FROM recipes WHERE id = 'r2'");
    const after = [find("soup"), count("recipe_search"), count("recipe_search_rows")];
    closeDatabase(db);
    expect(before).toEqual(["r1", "r2"]);
    expect(renamed).toEqual([["r2"], ["r1"]]);
    expect(after).toEqual([[], 1, 1]);
  });
});

describe("the migration that adds the categories to the search index", () => {
  it("finds recipes from before by their category, those of other servers included, and still by their text", () => {
    const db = migratedBefore("_search_categories");
    insertRow(db, "recipes", { id: "r1", owner_id: "u1", title: "Autumn soup", description: "", visibility: "private", ingredient_categories: JSON.stringify([{ name: "", ingredients: [{ name: "Pumpkin" }] }]), step_categories: "[]" });
    insertRow(db, "categories", { id: "c1", name: "Brunch", icon: "egg" });
    insertRow(db, "recipe_categories", { recipe_id: "r1", category_id: "c1" });
    insertRow(db, "peers", { key: "k1" });
    const entry = JSON.stringify({ description: "spicy", ingredients: ["Egg"], categories: ["Picnic"] });
    insertRow(db, "peer_recipes", { peer_key: "k1", recipe_id: "p1", version: "1", title: "Shakshuka", language: "en", total_time: 0, stars: 0, rating_count: 0, category_names: "[\"picnic\"]", entry, created_at: 1 });
    runMigrations(db, options);
    const count = (table: string, word: string) => (db.$client.query(`SELECT count(*) AS n FROM ${table} WHERE ${table} MATCH ?`).get(word) as { n: number }).n;
    const own = ["autumn", "pumpkin", "brunch", "picnic"].map((word) => count("recipe_search", word));
    const others = ["shakshuka", "spicy", "egg", "picnic", "brunch"].map((word) => count("peer_recipe_search", word));
    db.$client.run("DELETE FROM recipes WHERE id = 'r1'");
    const left = (db.$client.query("SELECT count(*) AS n FROM recipe_search").get() as { n: number }).n;
    closeDatabase(db);
    expect(own).toEqual([1, 1, 1, 0]);
    expect(others).toEqual([1, 1, 1, 1, 0]);
    expect(left).toBe(0);
  });
});

describe("the migration that marks changed meal plan entries", () => {
  it("marks a rule entry with servings or a note as touched and leaves the others alone", () => {
    const db = migratedBefore("_meal_plan_touched");
    planWithEntries(db, [
      { id: "plain-rule", source_type: "rule", created_at: 1 },
      { id: "rule-with-note", source_type: "rule", note: "Double it", created_at: 1 },
      { id: "rule-with-servings", source_type: "rule", servings: 6, created_at: 1 },
      { id: "manual-with-note", source_type: "manual", note: "Mine", created_at: 1 },
    ]);
    runMigrations(db, options);
    const rows = db.$client.query("SELECT id, touched FROM meal_plan_entries ORDER BY id").all();
    closeDatabase(db);
    expect(rows).toEqual([
      { id: "manual-with-note", touched: 0 },
      { id: "plain-rule", touched: 0 },
      { id: "rule-with-note", touched: 1 },
      { id: "rule-with-servings", touched: 1 },
    ]);
  });
});

describe("the migration that adds updated_at to meal plan entries", () => {
  it("starts every entry at its creation time", () => {
    const db = migratedBefore("_meal_plan_entry_updated");
    planWithEntries(db, [
      { id: "e1", source_type: "manual", created_at: 1_700_000_000 },
      { id: "e2", source_type: "rule", created_at: 1_750_000_000 },
    ]);
    runMigrations(db, options);
    const rows = db.$client.query("SELECT id, updated_at FROM meal_plan_entries ORDER BY id").all();
    closeDatabase(db);
    expect(rows).toEqual([
      { id: "e1", updated_at: 1_700_000_000 },
      { id: "e2", updated_at: 1_750_000_000 },
    ]);
  });
});

describe("the migration that adds foods", () => {
  it("lets the recipes that existed before be matched once, with grams, and not again until the food list changes", () => {
    const db = migratedBefore("_foods");
    const matcher = createFoodMatcher(builtInFoods().foods, builtInFoods().ambiguous);
    const food = builtInFoods().foods.find((candidate) => candidate.units.piece && matcher.match(candidate.names.en!.plural, "en")?.foodId === candidate.id)!;
    const ingredients = JSON.stringify([{ name: "", ingredients: [{ id: "a", name: food.names.en!.plural, amount: 2, unit: "" }, { id: "b", name: "Zzyzx paste", amount: 1, unit: "" }] }]);
    insertRow(db, "recipes", { id: "r1", owner_id: "u1", title: "Stew", visibility: "private", language: "en", ingredient_categories: ingredients, step_categories: "[]" });
    runMigrations(db, options);
    const matched = refreshRecipeFoods({ db });
    const again = refreshRecipeFoods({ db });
    const rows = db.$client.query("SELECT recipe_id, food_id, grams FROM recipe_foods").all();
    closeDatabase(db);
    expect([matched, again]).toEqual([1, 0]);
    expect(rows).toEqual([{ recipe_id: "r1", food_id: food.id, grams: 2 * food.units.piece! }]);
  });
});
