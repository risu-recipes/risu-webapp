import type { Recipe } from "@risu/shared/recipe";
import type { PublicUser } from "@risu/shared/user";

/** Only the owner edits a recipe; admins get no access to other people's recipes. */
export function canEditRecipe(recipe: Pick<Recipe, "owner">, user: Pick<PublicUser, "id"> | null): boolean {
  return user !== null && recipe.owner.id === user.id;
}
