import type { EntryRecipe, MealPlanEntry } from "@risu/shared/mealPlan";

export const plannedRecipePath = (copyId: string) => `/meal-plan/recipe/${encodeURIComponent(copyId)}`;

/** The recipe an entry shows and the page it opens. Null for a text and a recipe that is gone */
export function entryRecipeOf({ recipe, recipeId, copy, title }: MealPlanEntry): { recipe: EntryRecipe & { id: string }; path: string } | null {
  const id = copy?.id ?? recipeId;
  if (!recipe || !id) return null;
  return { recipe: { ...recipe, id, title }, path: copy ? plannedRecipePath(id) : `/recipe/${id}` };
}
