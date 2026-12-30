import type { RecipeDraft } from "@/models/recipe";
import { describe, expect, it } from "vitest";
import { getDefaultRecipe } from "@/models/recipe";
import { changedSentences, recipeChanges } from "./recipeChanges";

const step = (id: string, text: string) => ({ id, text, ingredientRefs: [] });
const recipe: RecipeDraft = {
  ...getDefaultRecipe(),
  title: "Noodles",
  difficulty: 1,
  prepTime: 600,
  amountsTo: { amount: 2, unit: "servings" },
  ingredientCategories: [{ name: "", ingredients: [{ id: "i1", name: "ground pork", amount: 450, unit: "g" }, { id: "i2", name: "chili", amount: 0, unit: "", info: "dried" }] }],
  stepCategories: [{ name: "", steps: [step("s1", "Boil the noodles."), step("s2", "Heat the pan. Fry the pork. Set aside."), step("s3", "Serve.")] }],
};

const changesOf = (after: Partial<RecipeDraft>) => recipeChanges(recipe, { ...recipe, ...after }).map(({ title, changes }) => [title, ...changes.map(({ from, to }) => [from, to])]);

describe("recipeChanges", () => {
  it("is empty for the same recipe", () => {
    expect(changesOf({})).toEqual([]);
  });

  it("lists changed, removed and added ingredients", () => {
    const ingredients = [{ id: "i1", name: "firm tofu", amount: 400, unit: "g" }, { id: "i3", name: "salt", amount: 0, unit: "" }];
    expect(changesOf({ ingredientCategories: [{ name: "", ingredients }] })).toEqual([["Ingredients", ["450 g ground pork", "400 g firm tofu"], ["chili, dried", undefined], [undefined, "salt"]]]);
  });

  it("shows the changed sentences of a step under its new number", () => {
    const steps = [step("s2", "Heat the pan. Fry the tofu. Set aside."), step("s3", "Serve."), step("s4", "Enjoy.")];
    expect(changesOf({ stepCategories: [{ name: "", steps }] })).toEqual([
      ["Step 1", ["Fry the pork.", "Fry the tofu."]],
      ["Step 3", [undefined, "Enjoy."]],
      ["Removed steps", ["Boil the noodles.", undefined]],
    ]);
  });

  it("says when only the order changed", () => {
    const steps = recipe.stepCategories[0]!.steps.toReversed();
    expect(changesOf({ stepCategories: [{ name: "", steps }] })).toEqual([["Steps", [undefined, "In a new order"]]]);
  });

  it("lists the details, also those that are gone", () => {
    expect(changesOf({ title: "Tofu noodles", difficulty: 3, prepTime: 0, amountsTo: { amount: 4, unit: "servings" }, note: "Mild", categoryIds: ["c1"] })).toEqual([
      ["Details", ["Noodles", "Tofu noodles"], ["Makes: 2 servings", "Makes: 4 servings"], ["Preparation: 10 min", undefined], ["Easy", "Medium"], [undefined, "Notes: Mild"], [undefined, "New categories"]],
    ]);
  });
});

describe("changedSentences", () => {
  it("leaves out what is the same before and after", () => {
    expect(changedSentences("A. B. C.", "A. C.")).toEqual({ from: "B.", to: undefined });
    expect(changedSentences("A.", "A. B.")).toEqual({ from: undefined, to: "B." });
  });
});
