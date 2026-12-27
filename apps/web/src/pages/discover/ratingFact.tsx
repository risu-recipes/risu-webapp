import type { FC } from "react";
import type { communityRating } from "@/utils/recipeUtils/communityRating";

export const RatingFact: FC<{ rating: NonNullable<ReturnType<typeof communityRating>> }> = ({ rating }) => (
  <>
    <span className="text-accent-ink shrink-0 whitespace-nowrap">{rating.stars}</span>
    <span>({rating.count})</span>
  </>
);
