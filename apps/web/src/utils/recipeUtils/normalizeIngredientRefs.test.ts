import { itemIdPattern } from "@risu/shared/recipe";
import { describe, expect, it } from "vitest";
import { normalizeIngredientRefs } from "./normalizeIngredientRefs";

const ingredient = (name: string, id?: string) =>
  ({ id, name, amount: 1, unit: "" }) as { id: string; name: string; amount: number; unit: string };

describe("normalizeIngredientRefs", () => {
  it("assigns ids and converts position refs across groups", () => {
    const result = normalizeIngredientRefs({
      ingredientCategories: [
        { name: "Dough", ingredients: [ingredient("Flour"), ingredient("Water")] },
        { name: "Topping", ingredients: [ingredient("Sugar")] },
      ],
      stepCategories: [{ name: "", steps: [{ text: "Mix", ingredientRefs: ["$.0", "$.2"] }] }],
    });
    const [flour, , sugar] = result.ingredientCategories.flatMap((c) => c.ingredients);
    expect(flour.id).toBeTruthy();
    expect(result.stepCategories[0].steps[0].ingredientRefs).toEqual([flour.id, sugar.id]);
  });

  it("replaces ids the API would refuse and keeps the links to them", () => {
    const result = normalizeIngredientRefs({
      ingredientCategories: [{ name: "", ingredients: [ingredient("Flour", "flour 1"), ingredient("Salt", "salt.2"), ingredient("Water", "water")] }],
      stepCategories: [{ name: "", steps: [{ id: "step.1", text: "Mix", ingredientRefs: ["flour 1", "salt.2", "water"] }] }],
    });
    const [flour, salt, water] = result.ingredientCategories[0].ingredients;
    expect(water.id).toBe("water");
    for (const id of [flour.id, salt.id, result.stepCategories[0].steps[0].id]) {
      expect(id).toMatch(itemIdPattern);
    }
    expect(result.stepCategories[0].steps[0].ingredientRefs).toEqual([flour.id, salt.id, "water"]);
  });

  it("gives a copied ingredient a new id and keeps links on the first", () => {
    const result = normalizeIngredientRefs({
      ingredientCategories: [
        { name: "", ingredients: [ingredient("Salt", "i1"), ingredient("Pepper", "i1")] },
        { name: "", ingredients: [ingredient("Sugar", "i1")] },
      ],
      stepCategories: [{ name: "", steps: [{ text: "Season", ingredientRefs: ["i1"] }] }],
    });
    const ids = result.ingredientCategories.flatMap((c) => c.ingredients.map((i) => i.id));
    expect(ids[0]).toBe("i1");
    expect(new Set(ids).size).toBe(3);
    expect(result.stepCategories[0].steps[0].ingredientRefs).toEqual(["i1"]);
  });

  it("keeps valid ids and drops dangling or duplicate refs", () => {
    const result = normalizeIngredientRefs({
      ingredientCategories: [{ name: "", ingredients: [ingredient("Egg", "e1")] }],
      stepCategories: [
        { name: "", steps: [{ text: "Crack", ingredientRefs: ["e1", "gone", "e1", "$.9"] }] },
      ],
    });
    expect(result.ingredientCategories[0].ingredients[0].id).toBe("e1");
    expect(result.stepCategories[0].steps[0].ingredientRefs).toEqual(["e1"]);
  });
});
