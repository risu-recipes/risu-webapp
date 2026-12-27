import type { Ingredient, Recipe } from "@/models/recipe";

export function getTotalTime(recipe: Pick<Recipe, "prepTime" | "cookingTime">) {
  return recipe.prepTime + recipe.cookingTime;
}

export function getAllIngredients(
  recipe: Pick<Recipe, "ingredientCategories">
): Ingredient[] {
  return recipe.ingredientCategories.flatMap((c) => c.ingredients);
}

export function getStepCount(recipe: Pick<Recipe, "stepCategories">): number {
  return recipe.stepCategories.reduce((sum, c) => sum + c.steps.length, 0);
}
