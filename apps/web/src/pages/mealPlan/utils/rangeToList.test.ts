import type { MealPlanEntry } from "@risu/shared/mealPlan";
import { describe, expect, it } from "vitest";
import { plannedCopy } from "@/test/mealPlanFixtures";
import { isRangeValid, plannedRecipes, presetRange, servingsOverrides } from "./rangeToList";

const entry = (id: string, date: string, recipeId: string | null, servings: number | null = null, recipeServings = 4): MealPlanEntry => ({
  unsuitableFor: [],
  id,
  date,
  slotId: "dinner",
  title: `Title ${recipeId}`,
  recipeId,
  copy: null,
  available: true,
  recipe: recipeId ? { title: `Title ${recipeId}`, totalTime: 0, difficulty: 1, servings: recipeServings, hasCover: false, coverThumbUrl: null, coverPosition: { x: 50, y: 50 }, imageVersion: 0, categoryIds: [] } : null,
  servings,
  note: "",
  source: { type: "manual", ruleId: null, ruleName: null },
  addedBy: null,
});

describe("presetRange", () => {
  it("runs from today to the end of the week, or seven days", () => {
    expect(presetRange("restOfWeek", "2026-12-16")).toEqual({ from: "2026-12-16", to: "2026-12-20" });
    expect(presetRange("next7Days", "2026-12-16")).toEqual({ from: "2026-12-16", to: "2026-12-22" });
  });

  it("is just today on a Sunday", () => {
    expect(presetRange("restOfWeek", "2026-12-20")).toEqual({ from: "2026-12-20", to: "2026-12-20" });
  });
});

describe("isRangeValid", () => {
  it("takes ordered real dates within the limit", () => {
    expect(isRangeValid("2026-12-14", "2026-12-20")).toBe(true);
    expect(isRangeValid("2026-12-14", "2026-12-14")).toBe(true);
    expect(isRangeValid("2026-12-20", "2026-12-14")).toBe(false);
    expect(isRangeValid("2026-12-14", "")).toBe(false);
    expect(isRangeValid("2026-02-30", "2026-03-02")).toBe(false);
    expect(isRangeValid("2026-01-01", "2026-03-31")).toBe(false);
  });
});

describe("plannedRecipes", () => {
  it("skips texts and unavailable recipes and keeps date order", () => {
    const rows = plannedRecipes([entry("e1", "2026-12-18", "b"), entry("e2", "2026-12-16", "a"), entry("e3", "2026-12-17", null), { ...entry("e4", "2026-12-17", "c"), recipe: null, available: false }]);
    expect(rows.map((row) => row.id)).toEqual(["a", "b"]);
  });

  it("starts at the entry's servings or the recipe's", () => {
    const [own, recipes] = plannedRecipes([entry("e1", "2026-12-16", "a", 2), entry("e2", "2026-12-17", "b", null, 6)]);
    expect(own.defaultServings).toBe(2);
    expect(recipes.defaultServings).toBe(6);
  });

  it("counts how often a recipe without servings is made", () => {
    const [once, more] = plannedRecipes([entry("e1", "2026-12-16", "a", null, 0), entry("e2", "2026-12-17", "b", 1.5, 0), entry("e3", "2026-12-18", "b", null, 0)]);
    expect(once).toMatchObject({ defaultServings: 1, recipeServings: 0 });
    expect(more).toMatchObject({ defaultServings: 2.5, recipeServings: 0 });
  });

  it("has a row for the plan's copy of a recipe from elsewhere", () => {
    const copied = { ...entry("e1", "2026-12-16", "a"), recipeId: null, copy: plannedCopy };
    expect(plannedRecipes([copied, { ...copied, id: "e2", date: "2026-12-17" }])).toMatchObject([{ id: "copy1", defaultServings: 8 }]);
  });

  it("adds up a recipe planned more than once, as the API does", () => {
    const [row] = plannedRecipes([entry("e1", "2026-12-16", "a"), entry("e2", "2026-12-18", "a", 2)]);
    expect(row.defaultServings).toBe(6);
    expect(row.places.map((place) => place.date)).toEqual(["2026-12-16", "2026-12-18"]);
  });
});

describe("servingsOverrides", () => {
  const rows = plannedRecipes([entry("e1", "2026-12-16", "a"), entry("e2", "2026-12-17", "b")]);

  it("sends only what differs from the default", () => {
    expect(servingsOverrides(rows, { a: 4, b: 8 })).toEqual([{ recipeId: "b", servings: 8 }]);
    expect(servingsOverrides(rows, {})).toEqual([]);
  });
});
