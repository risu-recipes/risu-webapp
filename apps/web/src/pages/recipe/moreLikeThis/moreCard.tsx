import type { FC } from "react";
import type { RecipeOverview } from "../../../models/recipe";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { RecipePhoto } from "../../../components/recipePhoto/recipePhoto";
import { ownerName } from "../../../utils/ownerName";
import { getTotalTime } from "../../../utils/recipeUtils/recipeHelpers";
import { formatSetDuration } from "../../../utils/recipeUtils/recipeLabels";

/** A recipe of "More like this": picture, title and "25 min · by Leo" */
export const MoreCard: FC<{ recipe: RecipeOverview; viewerId?: string }> = ({ recipe, viewerId }) => {
  const { t } = useTranslation("home");
  const by = recipe.owner.id !== viewerId && t("recipeCard.by", { name: ownerName(recipe.owner.id, recipe.owner.displayName) });
  const meta = [formatSetDuration(getTotalTime(recipe)), by].filter(Boolean).join(" · ");
  return (
    <li className="shrink-0">
      <Link to={`/recipe/${recipe.id}`} className="more-card">
        <RecipePhoto recipe={recipe} categories={recipe.categories} className="aspect-[10/7] w-full rounded-card" />
        <span className="row-title mt-2 block truncate">{recipe.title}</span>
        {meta && <span className="text-muted block truncate text-xs">{meta}</span>}
      </Link>
    </li>
  );
};
