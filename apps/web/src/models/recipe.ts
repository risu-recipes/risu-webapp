import type { Category } from "@risu/shared/category";
import type { Recipe as ApiRecipe, RecipeInput, RecipeSummary } from "@risu/shared/recipe";
import { generateId } from "../utils/idUtils";

export type { MealSlot } from "@risu/shared/category";
export type { Ingredient, RecipeVisibility, Step } from "@risu/shared/recipe";

export type RecipeCategory = Category;
export type IngredientCategory = RecipeInput["ingredientCategories"][number];
export type StepCategory = RecipeInput["stepCategories"][number];
export type RecipeSource = RecipeInput["sources"][number];

/** A recipe as the API returns it, with its categories filled in */
export type Recipe = ApiRecipe & { categories: RecipeCategory[] };

/** An entry of a recipe list: no ingredients or steps */
export type RecipeOverview = RecipeSummary & { categories: RecipeCategory[] };

/** What the editor works on: the fields the API takes when a recipe is saved */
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
    // Four is what most dishes feed; a recipe that makes 0 has nothing to scale by (see `scalingOf`)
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
