import { describe, expect, it } from "vitest";
import { listedRecipePath } from "./listedRecipePath";

describe("the page of a recipe on the shopping list", () => {
  it("is here or, for a recipe planned from Discover, at its server or source", () => {
    expect(listedRecipePath({ recipeId: "r1", outsideRef: null })).toBe("/recipe/r1");
    expect(listedRecipePath({ recipeId: null, outsideRef: "source.themealdb/52772" })).toBe("/communities/source.themealdb/recipe/52772");
  });

  it("is missing once the recipe is gone", () => {
    expect(listedRecipePath({ recipeId: null, outsideRef: null })).toBeNull();
  });
});
