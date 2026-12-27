import type { Recipe, RecipeInput } from "@risu/shared/recipe";
import { recipeInputSchema } from "@risu/shared/recipe";

export function toRecipeInput(recipe: Recipe): RecipeInput {
  return recipeInputSchema.parse(recipe);
}
