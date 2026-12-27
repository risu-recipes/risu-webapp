import type { RecipeCommunity } from "@risu/shared/recipe";
import { formatRating } from "./recipeFacts";

/** Null while nobody rated the recipe */
export function communityRating(community: Pick<RecipeCommunity, "average" | "count"> | undefined): { stars: string; count: number } | null {
  if (!community?.average || community.count === 0) return null;
  const stars = formatRating(community.average);
  return stars ? { stars, count: community.count } : null;
}
