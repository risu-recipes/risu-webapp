import type { RecipeCommunity } from "@risu/shared/recipe";
import { formatRating } from "../recipeUtils/recipeLabels";

/** "★ 4.6" and the number of ratings, or null while nobody rated the recipe */
export function communityRating(community: RecipeCommunity | undefined): { stars: string; count: number } | null {
  if (!community?.average || community.count === 0) return null;
  const stars = formatRating(community.average);
  return stars ? { stars, count: community.count } : null;
}
