import type { DiscoverRecipe } from "@risu/shared/community";
import { isCommunityRecipe } from "@risu/shared/community";
import { communityRecipePath } from "./communityRecipe";

/** Tells recipes from different servers apart, whose ids can be the same */
export function discoverRecipeKey(recipe: DiscoverRecipe): string {
  return isCommunityRecipe(recipe) ? `${recipe.server.key}/${recipe.id}` : recipe.id;
}

export function discoverRecipePath(recipe: DiscoverRecipe): string {
  return isCommunityRecipe(recipe) ? communityRecipePath(recipe.server.key, recipe.id) : `/recipe/${recipe.id}`;
}

/** What `RecipePhoto` shows of it. A picture from elsewhere has its own address */
export function discoverRecipePhoto(recipe: DiscoverRecipe) {
  const { id, title, coverPosition } = recipe;
  return isCommunityRecipe(recipe)
    ? { recipe: { id, title, coverPosition, hasCover: recipe.coverThumbUrl !== null, imageVersion: 0 }, src: recipe.coverThumbUrl }
    : { recipe };
}
