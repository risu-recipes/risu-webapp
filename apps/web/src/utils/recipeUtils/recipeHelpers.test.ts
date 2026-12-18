import { describe, expect, it } from "vitest";
import { getDefaultRecipe } from "../../models/recipe";
import { getAllIngredients, getStepCount, getTotalTime } from "./recipeHelpers";

const ingredient = (id: string) => ({ id, name: id, amount: 1, unit: "" });
const step = { id: "s", text: "Stir", ingredientRefs: [] };

describe("recipe helpers", () => {
  const recipe = {
    ...getDefaultRecipe(),
    prepTime: 600,
    cookingTime: 900,
    ingredientCategories: [
      { name: "A", ingredients: [ingredient("a"), ingredient("b")] },
      { name: "B", ingredients: [ingredient("c")] },
    ],
    stepCategories: [
      { name: "", steps: [step, step] },
      { name: "", steps: [step] },
    ],
  };

  it("adds prep and cooking time", () => {
    expect(getTotalTime(recipe)).toBe(1500);
  });

  it("flattens ingredients across groups", () => {
    expect(getAllIngredients(recipe).map((i) => i.id)).toEqual(["a", "b", "c"]);
  });

  it("counts steps across groups", () => {
    expect(getStepCount(recipe)).toBe(3);
  });
});
