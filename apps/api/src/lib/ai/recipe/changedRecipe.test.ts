import type { RecipeInput } from "@risu/shared/recipe";
import type { AiChangedRecipe } from "./changedRecipe";
import { recipeInputSchema } from "@risu/shared/recipe";
import { describe, expect, it } from "bun:test";
import { changedRecipe, showRecipe } from "./changedRecipe";

const categories = [{ id: "c1", name: "Soup" }, { id: "c2", name: "Dinner" }];

const recipe = recipeInputSchema.parse({
  title: "Noodles",
  language: "en",
  visibility: "public",
  difficulty: 2,
  rating: 4,
  prepTime: 610,
  cookingTime: 20,
  amountsTo: { amount: 2, unit: "servings" },
  categoryIds: ["c2"],
  ingredientCategories: [{ name: "", ingredients: [{ id: "ing-1", name: "Pork", amount: 450, unit: "g", food: "pork" }, { id: "ing-2", name: "Oil", amount: 0, unit: "", scales: false, info: "neutral", food: "none" }] }],
  stepCategories: [{ name: "", steps: [{ id: "step-1", text: "Fry the pork for 5 minutes.", ingredientRefs: ["ing-1", "ing-2"], timer: { seconds: 300 } }, { id: "step-2", text: "", timer: "off" }, { id: "step-3", text: "Serve.", timer: "off" }] }],
  sources: [{ name: "Grandma", url: "https://a.test" }, { name: "Book", url: "" }],
});

function change(edit: (shown: AiChangedRecipe) => void): RecipeInput {
  const shown = showRecipe(recipe, categories);
  const answer = structuredClone(shown.recipe);
  edit(answer);
  return changedRecipe(recipe, shown, answer, categories)!;
}

describe("changedRecipe", () => {
  it("shows the AI short ids and names instead of what is stored", () => {
    expect(showRecipe(recipe, categories).recipe).toMatchObject({
      prepMinutes: 10,
      cookMinutes: 0,
      difficulty: "easy",
      categories: ["Dinner"],
      source: "Grandma",
      stepGroups: [{ steps: [{ id: "s1", ingredientIds: ["i1", "i2"] }, { id: "s2" }, { id: "s3" }] }],
    });
  });

  it("changes nothing when the AI repeats the recipe", () => {
    expect(change(() => {})).toEqual(recipe);
  });

  it("keeps the spaces around texts the AI did not change", () => {
    const spaced: RecipeInput = {
      ...recipe,
      description: "Quick.\n",
      note: " Mild ",
      ingredientCategories: [{ name: "", ingredients: [{ id: "ing-1", name: "Pork ", amount: 450, unit: "g ", info: " fat", food: "pork" }] }],
      stepCategories: [{ name: "", steps: [{ id: "step-1", text: "Fry.\n", ingredientRefs: ["ing-1"] }] }],
    };
    const shown = showRecipe(spaced, categories);
    const { ingredientGroups, stepGroups, ...facts } = shown.recipe;
    const trimmed = { ...facts, description: "Quick.", note: "Mild", ingredientGroups: [{ name: "", ingredients: [{ ...ingredientGroups[0]!.ingredients[0]!, name: "Pork", unit: "g", note: "fat" }] }], stepGroups: [{ name: "", steps: [{ ...stepGroups[0]!.steps[0]!, text: "Fry." }] }] };
    expect(changedRecipe(spaced, shown, trimmed, categories)).toEqual(spaced);
  });

  it("keeps ids, so pictures stay with their steps, and drops what belonged to the old text", () => {
    const changed = change(({ ingredientGroups: [group], stepGroups: [steps] }) => {
      Object.assign(group!.ingredients[0]!, { name: "Tofu", amount: 400 });
      steps!.steps[0]!.text = "Fry the tofu for 8 minutes.";
      steps!.steps[2]!.text = "Serve hot.";
    });
    expect(changed.ingredientCategories[0]!.ingredients).toEqual([{ id: "ing-1", name: "Tofu", amount: 400, unit: "g" }, recipe.ingredientCategories[0]!.ingredients[1]!]);
    expect(changed.stepCategories[0]!.steps).toEqual([
      { id: "step-1", text: "Fry the tofu for 8 minutes.", ingredientRefs: ["ing-1", "ing-2"] },
      recipe.stepCategories[0]!.steps[1]!,
      { id: "step-3", text: "Serve hot.", ingredientRefs: [], timer: "off" },
    ]);
    expect(changed).toMatchObject({ visibility: "public", rating: 4, difficulty: 2, prepTime: 610, cookingTime: 20, sources: recipe.sources });
  });

  it("gives new parts ids of their own, also when the AI uses one twice or makes one up", () => {
    const changed = change(({ ingredientGroups: [group], stepGroups: [steps] }) => {
      group!.ingredients.push({ ...group!.ingredients[0]!, name: "Salt" }, { ...group!.ingredients[0]!, id: "ing-1", name: "Pepper" });
      steps!.steps.push({ id: "s1", text: "Season.", ingredientIds: ["ing-1"] });
    });
    const ingredients = changed.ingredientCategories[0]!.ingredients;
    expect(new Set(ingredients.map(({ id }) => id)).size).toBe(4);
    expect(changed.stepCategories[0]!.steps[3]!.ingredientRefs).toEqual([ingredients[3]!.id]);
    expect(changed.stepCategories[0]!.steps[3]!.id).not.toBe("step-1");
  });

  it("is null when nothing is left to save", () => {
    const shown = showRecipe(recipe, categories);
    expect(changedRecipe(recipe, shown, { ...shown.recipe, title: "" }, categories)).toBeNull();
  });
});
