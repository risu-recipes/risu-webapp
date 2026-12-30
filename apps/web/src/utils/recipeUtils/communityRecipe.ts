import type { Category } from "@risu/shared/category";
import type { CommunityRecipe } from "@risu/shared/community";
import type { Recipe } from "@/models/recipe";
import { withCategories } from "./recipeCategories";
import { sharedToRecipe } from "./sharedRecipe";

export function communityRecipePath(serverKey: string, id: string): string {
  return `/communities/${encodeURIComponent(serverKey)}/recipe/${encodeURIComponent(id)}`;
}

export const communityProgressKey = (serverKey: string, id: string) => `community:${serverKey}:${id}`;

/** Like a shared recipe, plus the categories this server has and the stars of its own server */
export function communityToRecipe(recipe: CommunityRecipe, categories: Category[]): Recipe {
  const { server: _server, ownerName: _ownerName, otherCategories: _otherCategories, originalUrl: _originalUrl, stars, ...shared } = recipe;
  return withCategories(categories)({
    ...sharedToRecipe(shared),
    visibility: "public" as const,
    categoryIds: recipe.categoryIds,
    unsuitable: recipe.unsuitable,
    community: { ...stars, mine: null },
  });
}
