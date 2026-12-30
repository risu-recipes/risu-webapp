import { describe, expect, it } from "vitest";
import { makeEntry, plannedCopy } from "@/test/mealPlanFixtures";
import { entryRecipeOf } from "./entryRecipe";

describe("the recipe of an entry", () => {
  it("opens the recipe, or the plan's copy of one from elsewhere", () => {
    expect(entryRecipeOf(makeEntry())).toMatchObject({ path: "/recipe/r1", recipe: { id: "r1", title: "Shakshuka" } });
    expect(entryRecipeOf(makeEntry({ recipeId: null, copy: plannedCopy }))).toMatchObject({ path: "/meal-plan/recipe/copy1", recipe: { id: "copy1" } });
  });

  it("is missing for a text and for a recipe that is gone", () => {
    expect(entryRecipeOf(makeEntry({ recipeId: null, recipe: null }))).toBeNull();
    expect(entryRecipeOf(makeEntry({ recipe: null, available: false }))).toBeNull();
  });
});
