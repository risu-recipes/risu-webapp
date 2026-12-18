import type { Recipe, RecipeInput } from "@risu/shared/recipe";
import { recipeInputSchema } from "@risu/shared/recipe";

/** What the API takes to save the recipe again: its own fields, without what the server adds. */
export function toRecipeInput(recipe: Recipe): RecipeInput {
  return recipeInputSchema.parse(recipe);
}
