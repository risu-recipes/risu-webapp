import type { Category } from "@risu/shared/category";
import type { CommunityRecipe } from "@risu/shared/community";
import type { Recipe } from "@/models/recipe";
import { withCategories } from "./recipeCategories";
import { sharedToRecipe } from "./sharedRecipe";

/** The page of a recipe of another server */
export function communityRecipePath(serverKey: string, id: string): string {
  return `/communities/${encodeURIComponent(serverKey)}/recipe/${encodeURIComponent(id)}`;
}

/** Under which the steps done and the servings are kept on this device */
export const communityProgressKey = (serverKey: string, id: string) => `community:${serverKey}:${id}`;

/** For the parts of the recipe page: like a shared recipe, with the categories this server has too and the stars of its own server */
export function communityToRecipe(recipe: CommunityRecipe, categories: Category[]): Recipe {
  const { server: _server, ownerName: _ownerName, otherCategories: _otherCategories, stars, ...shared } = recipe;
  return withCategories(categories)({
    ...sharedToRecipe(shared),
    visibility: "public" as const,
    categoryIds: recipe.categoryIds,
    community: { ...stars, mine: null },
  });
}
