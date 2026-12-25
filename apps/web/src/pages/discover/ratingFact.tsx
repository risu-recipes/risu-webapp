import type { FC } from "react";
import type { communityRating } from "@/utils/recipeUtils/communityRating";

/** "★ 4.8 (31)" in the grey line of a recipe */
export const RatingFact: FC<{ rating: NonNullable<ReturnType<typeof communityRating>> }> = ({ rating }) => (
  <>
    <span className="text-accent-ink shrink-0 whitespace-nowrap">{rating.stars}</span>
    <span>({rating.count})</span>
  </>
);
