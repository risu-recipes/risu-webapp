import { describe, expect, it } from "vitest";
import { makeRecipe } from "../../test/recipeFixtures";
import { toRecipeInput } from "./recipeInput";

describe("toRecipeInput", () => {
  it("keeps the recipe's own fields, with the step ids that pictures hang on", () => {
    const steps = [{ id: "s1", text: "Stir", ingredientRefs: [] }];
    const recipe = makeRecipe({ title: "Soup", categoryIds: ["c1"], stepCategories: [{ name: "", steps }] });
    const input = toRecipeInput(recipe);
    expect(input.title).toBe("Soup");
    expect(input.categoryIds).toEqual(["c1"]);
    expect(input.stepCategories[0].steps).toEqual(steps);
  });

  it("drops what the server adds", () => {
    const input = toRecipeInput(makeRecipe({ labelIds: ["l1"], hasCover: true }));
    expect(input).not.toHaveProperty("id");
    expect(input).not.toHaveProperty("owner");
    expect(input).not.toHaveProperty("labelIds");
    expect(input).not.toHaveProperty("categories");
  });
});
