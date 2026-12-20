import type { RecipeSummary } from "@risu/shared/recipe";
import type { FC } from "react";
import type { RecipeCategory } from "../../models/recipe";
import { useTranslation } from "react-i18next";
import { RecipeTile } from "../../components/recipeTile/recipeTile";
import { SaveToggle } from "../../components/saveToggle/saveToggle";
import { VisibilityBadge } from "../../components/visibilityBadge/visibilityBadge";
import { communityRating } from "../../utils/discover/communityRating";
import { ownerName } from "../../utils/ownerName";
import { formatDuration } from "../../utils/recipeUtils/recipeLabels";

interface DiscoverRecipeCardProps {
  recipe: RecipeSummary;
  categories: RecipeCategory[];
  isSaved: boolean;
  /** Without it there is no save button (visitors, own recipes) */
  onToggleSave?: () => void;
}

/** A public (or household) recipe: photo, time, owner, a house for household ones and the community rating, with a save button. */
export const DiscoverRecipeCard: FC<DiscoverRecipeCardProps> = ({ recipe, categories, isSaved, onToggleSave }) => {
  const { t } = useTranslation("community");
  const rating = communityRating(recipe.community);
  const meta = [
    { key: "owner", node: <span className="truncate">{t("card.by", { name: ownerName(recipe.owner.id, recipe.owner.displayName) })}</span> },
    recipe.visibility === "household" && { key: "visibility", node: <VisibilityBadge iconOnly visibility="household" /> },
    rating && {
      key: "rating",
      node: (
        <>
          <span className="text-accent-ink">{rating.stars}</span>
          <span>({rating.count})</span>
        </>
      ),
    },
  ].filter((part) => !!part);
  return (
    <RecipeTile
      recipe={recipe}
      categories={categories}
      time={recipe.totalTime > 0 ? formatDuration(recipe.totalTime) : undefined}
      meta={meta}
      action={onToggleSave && <SaveToggle isSaved={isSaved} label={t(isSaved ? "card.unsave" : "card.save", { title: recipe.title })} onToggle={onToggleSave} />}
    />
  );
};
