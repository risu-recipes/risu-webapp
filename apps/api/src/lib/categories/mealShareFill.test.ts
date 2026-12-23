import { afterEach, describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";
import { createContext } from "../../createContext";
import { closeDatabase } from "../../db/connection";
import { categories, instanceSettings } from "../../db/schema";
import { createTestContext } from "../../test/createTestContext";
import { listCategories } from "./categories";
import { categoryMealSharesSeededKey, fillCategoryMealShares, mealShareFromName } from "./mealShareFill";

let test: ReturnType<typeof createTestContext>;

const sharesByName = () => Object.fromEntries(listCategories(test.ctx.db).map((category) => [category.name, category.mealShare]));

/** An instance from before the shares: categories without one, and no mark that the fill ran */
function beforeShares(names: string[]) {
  test.ctx.db.delete(categories).run();
  test.ctx.db.delete(instanceSettings).where(eq(instanceSettings.key, categoryMealSharesSeededKey)).run();
  test.ctx.db.insert(categories).values(names.map((name) => ({ name, icon: "pot" as const, tint: null }))).run();
}

describe("mealShareFromName", () => {
  it.each([
    ["Breakfast", 25],
    ["Frühstück", 25],
    ["FRUHSTUCK", 25],
    ["Sunday brunch", 25],
    ["Lunch", 35],
    ["Mittagessen", 35],
    ["Dinner", 35],
    ["Abendbrot", 35],
    ["Desserts", 10],
    ["Kuchen & Torten", 10],
    ["Getränk", 10],
    ["Süßes", 10],
    ["Dinner ideas", 35],
  ] as const)("reads %s as %d percent", (name, share) => {
    expect(mealShareFromName(name)).toBe(share);
  });

  it("gives no share to other names, names of two meals, or parts of words", () => {
    for (const name of ["Quick & Easy", "Italian", "Getränke", "Lunch & Dinner", "Breakfast or dessert", "Snackbar classics", "Pancakes", "Morgens"]) {
      expect(mealShareFromName(name)).toBeNull();
    }
  });
});

describe("filling the shares", () => {
  afterEach(() => {
    test.cleanup();
  });

  it("leaves a fresh instance with the shares of the defaults and marks the fill as done", () => {
    test = createTestContext();
    expect(sharesByName()).toEqual({ Breakfast: 25, Dessert: 10, Dinner: 35, Lunch: 35 });
    expect(test.ctx.db.select().from(instanceSettings).where(eq(instanceSettings.key, categoryMealSharesSeededKey)).get()).toBeDefined();
  });

  it("gives the categories of an existing instance the share their name stood for; others stay empty", () => {
    test = createTestContext();
    beforeShares(["Frühstück", "Abendessen", "Kuchen", "Quick & Easy", "Morgens"]);
    fillCategoryMealShares(test.ctx.db);
    expect(sharesByName()).toEqual({ "Abendessen": 35, "Frühstück": 25, "Kuchen": 10, "Morgens": null, "Quick & Easy": null });
  });

  it("keeps a share that is set already", () => {
    test = createTestContext();
    beforeShares(["Breakfast"]);
    test.ctx.db.update(categories).set({ mealShare: 30 }).run();
    fillCategoryMealShares(test.ctx.db);
    expect(sharesByName()).toEqual({ Breakfast: 30 });
  });

  it("runs once: a share the admin cleared stays cleared, also across a restart", () => {
    test = createTestContext();
    beforeShares(["Breakfast", "Snacks"]);
    fillCategoryMealShares(test.ctx.db);
    test.ctx.db.update(categories).set({ mealShare: null }).where(eq(categories.name, "Breakfast")).run();
    fillCategoryMealShares(test.ctx.db);
    expect(sharesByName()).toEqual({ Breakfast: null, Snacks: 10 });
    const restarted = createContext(test.ctx.config);
    expect(Object.fromEntries(listCategories(restarted.ctx.db).map((category) => [category.name, category.mealShare]))).toEqual({ Breakfast: null, Snacks: 10 });
    closeDatabase(restarted.ctx.db);
  });

  it("runs at startup on an instance from before the shares", () => {
    test = createTestContext();
    beforeShares(["Dinner", "Vegan"]);
    const restarted = createContext(test.ctx.config);
    expect(Object.fromEntries(listCategories(restarted.ctx.db).map((category) => [category.name, category.mealShare]))).toEqual({ Dinner: 35, Vegan: null });
    closeDatabase(restarted.ctx.db);
  });
});
