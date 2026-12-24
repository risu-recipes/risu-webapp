import type { FC, ReactNode } from "react";
import type { Recipe } from "../../../models/recipe";
import { useTranslation } from "react-i18next";
import { formatRating, formatRecipeMeta } from "../../../utils/recipeUtils/recipeLabels";
import { TimeFact } from "./timeFact";

interface RecipeFactsProps {
  recipe: Recipe;
  /** The owner sees their own rating; others see the community's on public recipes. */
  isOwner: boolean;
  /** More facts at the end of the line, each in a `span` (how often it was cooked) */
  children?: ReactNode;
}

/** The line under the title: "20 min › · Easy · ★ 4.0"; what is not filled in or not rated is left out. */
export const RecipeFacts: FC<RecipeFactsProps> = ({ recipe, isOwner, children }) => {
  const { t } = useTranslation("recipe");
  const { prep, cook, total, level, rating: ownRating } = formatRecipeMeta(recipe);
  const community = recipe.visibility === "public" ? formatRating(recipe.community.average) : undefined;
  const rating = isOwner ? ownRating : community;
  return (
    <div className="recipe-facts">
      {total && <TimeFact total={total} prep={prep} cook={cook} />}
      {level && <span>{level}</span>}
      {rating && (
        <span>
          <span className="sr-only">{t(isOwner ? "stats.rating" : "stats.community")}</span>
          <span className="text-accent-ink font-bold">{rating}</span>
        </span>
      )}
      {children}
    </div>
  );
};
