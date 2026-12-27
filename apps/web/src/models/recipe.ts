import type { Category } from "@risu/shared/category";
import type { Recipe as ApiRecipe, RecipeInput, RecipeSummary } from "@risu/shared/recipe";
import { generateId } from "../utils/idUtils";

export type { Ingredient, RecipeVisibility, Step } from "@risu/shared/recipe";

export type RecipeCategory = Category;
export type IngredientCategory = RecipeInput["ingredientCategories"][number];
export type StepCategory = RecipeInput["stepCategories"][number];
export type RecipeSource = RecipeInput["sources"][number];

export type Recipe = ApiRecipe & { categories: RecipeCategory[] };

/** No ingredients or steps */
export type RecipeOverview = RecipeSummary & { categories: RecipeCategory[] };

export type RecipeDraft = RecipeInput;

export function getDefaultRecipe(language = "en"): RecipeDraft {
  return {
    title: "",
    description: "",
    language,
    visibility: "private",
    categoryIds: [],
    difficulty: 0,
    rating: null,
    prepTime: 0,
    cookingTime: 0,
    ingredientCategories: [
      {
        name: "",
        ingredients: [{ id: generateId(), name: "", amount: 1, unit: "" }],
      },
    ],
    // Four feeds most dishes; 0 has nothing to scale by (`scalingOf`)
    amountsTo: {
      amount: 4,
      unit: "",
    },
    stepCategories: [
      {
        name: "",
        steps: [],
      },
    ],
    note: "",
    sources: [],
  };
}
