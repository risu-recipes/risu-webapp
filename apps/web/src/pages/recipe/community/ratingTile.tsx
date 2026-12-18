import type { FC } from "react";
import type { Recipe } from "../../../models/recipe";
import { Surface } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { StarRating } from "../../../components/starRating/starRating";
import { useRecipeCommunity } from "./useRecipeCommunity";

interface RatingTileProps {
  recipe: Recipe;
  onChanged: () => void;
}

/** The viewer's own stars on someone else's public recipe: set, change, or tap the same ones to remove. */
export const RatingTile: FC<RatingTileProps> = ({ recipe, onChanged }) => {
  const { t } = useTranslation("recipe");
  const { isPending, rate } = useRecipeCommunity(recipe, onChanged);
  return (
    <Surface className="stat-tile flex flex-col">
      <p className="text-muted text-xs">{t("community.yourRating")}</p>
      <StarRating value={recipe.community.mine} isDisabled={isPending} onChange={(stars) => void rate(stars)} />
    </Surface>
  );
};
