import type { Ingredient, Recipe } from "../../models/recipe";

/** Prep plus cooking time in seconds. */
export function getTotalTime(recipe: Pick<Recipe, "prepTime" | "cookingTime">) {
  return recipe.prepTime + recipe.cookingTime;
}

/** Every ingredient of a recipe, across all ingredient groups. */
export function getAllIngredients(
  recipe: Pick<Recipe, "ingredientCategories">
): Ingredient[] {
  return recipe.ingredientCategories.flatMap((c) => c.ingredients);
}

/** Number of steps of a recipe, across all step groups. */
export function getStepCount(recipe: Pick<Recipe, "stepCategories">): number {
  return recipe.stepCategories.reduce((sum, c) => sum + c.steps.length, 0);
}
