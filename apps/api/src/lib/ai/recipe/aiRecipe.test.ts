import { recipeLimits } from "@risu/shared/recipe";
import { describe, expect, it } from "bun:test";
import { aiRecipe } from "../../../test/fakeAi";
import { fromAiRecipe } from "./aiRecipe";

const categories = [{ id: "c1", name: "Soup" }, { id: "c2", name: "Dinner" }];

describe("fromAiRecipe", () => {
  it("turns minutes, levels, names and ids into what the app stores", () => {
    expect(fromAiRecipe(aiRecipe({ categories: [" soup", "Unknown"] }), categories)).toEqual({
      title: "Leek soup",
      description: "",
      language: "en",
      categoryIds: ["c1"],
      difficulty: 1,
      rating: 0,
      prepTime: 900,
      cookingTime: 1800,
      amountsTo: { amount: 4, unit: "servings" },
      ingredientCategories: [{ name: "", ingredients: [{ id: "ing-1", name: "Leek", amount: 2, unit: "", info: "sliced" }, { id: "ing-2", name: "Oil", amount: 0, unit: "", scales: false }] }],
      stepCategories: [{ name: "", steps: [{ id: "step-1", text: "Fry the leek.", ingredientRefs: ["ing-1", "ing-2"] }] }],
      note: "",
      sources: [],
    });
  });

  it("names the page before the source the AI saw", () => {
    const recipe = aiRecipe({ source: "Grandma" });
    expect(fromAiRecipe(recipe, [])!.sources).toEqual([{ name: "Grandma", url: "" }]);
    expect(fromAiRecipe(recipe, [], { page: { url: "https://a.test/r", siteName: "A" } })!.sources).toEqual([{ name: "A", url: "https://a.test/r" }]);
  });

  it("survives odd values: ids used twice, negative amounts, endless texts, unknown languages", () => {
    const ingredient = { id: "x", name: "Salt", amount: -1, unit: "g", scales: true, note: "" };
    const recipe = fromAiRecipe(
      aiRecipe({
        title: "x".repeat(500),
        language: "English",
        prepMinutes: -5,
        cookMinutes: 1e30,
        ingredientGroups: [{ name: "", ingredients: [ingredient, { ...ingredient, name: "Pepper" }, { ...ingredient, name: " " }] }],
        stepGroups: [{ name: "", steps: [{ text: "Mix", ingredientIds: ["x", "x"] }, { text: " ", ingredientIds: [] }] }, { name: "Empty", steps: [] }],
      }),
      []
    )!;
    expect(recipe.title).toHaveLength(recipeLimits.title);
    expect(recipe).not.toHaveProperty("language");
    expect(recipe.prepTime).toBe(0);
    expect(Number.isSafeInteger(recipe.cookingTime)).toBe(true);
    expect(recipe.ingredientCategories[0]!.ingredients.map(({ id, amount }) => [id, amount])).toEqual([["ing-1", 0], ["ing-2", 0]]);
    expect(recipe.stepCategories).toEqual([{ name: "", steps: [{ id: "step-1", text: "Mix", ingredientRefs: ["ing-1"] }] }]);
  });

  it("refuses a recipe without a title or without content", () => {
    expect(fromAiRecipe(aiRecipe({ title: " " }), [])).toBeNull();
    expect(fromAiRecipe(aiRecipe({ ingredientGroups: [], stepGroups: [] }), [])).toBeNull();
  });
});
