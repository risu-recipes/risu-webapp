import type { MealPlanEntry } from "@risu/shared/mealPlan";
import { describe, expect, it } from "vitest";
import { entryAddedBy, entrySubtitle } from "./entrySubtitle";

const entry = (patch: Partial<MealPlanEntry>): MealPlanEntry => ({
  unsuitableFor: [],
  id: "e1",
  date: "2026-12-16",
  slotId: "s",
  title: "Soup",
  recipeId: "r1",
  copy: null,
  available: true,
  recipe: null,
  servings: null,
  note: "",
  source: { type: "manual", ruleId: null, ruleName: null },
  addedBy: { userId: "u1", displayName: "Anna", username: "anna" },
  ...patch,
});

describe("entrySubtitle", () => {
  it("names the rule that filled the entry", () => {
    expect(entrySubtitle(entry({ source: { type: "rule", ruleId: "x", ruleName: "Soup Sunday" } }), true)).toEqual("by rule: Soup Sunday");
  });

  it("names who added a manual entry, only in a shared plan", () => {
    expect(entrySubtitle(entry({}), true)).toEqual("added by Anna");
    expect(entrySubtitle(entry({}), false)).toBeUndefined();
    expect(entrySubtitle(entry({ addedBy: null }), true)).toBeUndefined();
  });

  it("says when the recipe is gone", () => {
    expect(entrySubtitle(entry({ available: false }), true)).toEqual("recipe not available any more");
  });

  it("does not call a manual text unavailable", () => {
    expect(entrySubtitle(entry({ recipeId: null }), false)).toBeUndefined();
  });
});

describe("entryAddedBy", () => {
  it("is the person only where the subtitle names them", () => {
    expect(entryAddedBy(entry({}), true)).toEqual({ userId: "u1", displayName: "Anna", username: "anna" });
    expect(entryAddedBy(entry({}), false)).toBeNull();
    expect(entryAddedBy(entry({ available: false }), true)).toBeNull();
    expect(entryAddedBy(entry({ source: { type: "rule", ruleId: "x", ruleName: "Soup Sunday" } }), true)).toBeNull();
  });
});
