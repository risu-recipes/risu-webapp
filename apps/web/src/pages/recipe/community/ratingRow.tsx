import type { FC } from "react";
import type { Recipe } from "../../../models/recipe";
import { useTranslation } from "react-i18next";
import { StarRating } from "../../../components/starRating/starRating";
import { useRecipeCommunity } from "./useRecipeCommunity";

interface RatingRowProps {
  recipe: Recipe;
  onChanged: () => void;
}

/** The viewer's own stars on someone else's public recipe: set, change, or tap the same ones to remove. */
export const RatingRow: FC<RatingRowProps> = ({ recipe, onChanged }) => {
  const { t } = useTranslation("recipe");
  const { isPending, rate } = useRecipeCommunity(recipe, onChanged);
  return (
    <div className="flex items-center gap-2">
      <span className="hint">{t("community.yourRating")}</span>
      <StarRating value={recipe.community.mine} isDisabled={isPending} onChange={(stars) => void rate(stars)} />
    </div>
  );
};
