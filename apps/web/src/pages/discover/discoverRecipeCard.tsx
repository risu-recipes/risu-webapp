import type { RecipeSummary } from "@risu/shared/recipe";
import type { FC } from "react";
import type { RecipeCategory } from "../../models/recipe";
import { Chip } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { RecipePhoto } from "../../components/recipePhoto/recipePhoto";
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
  return (
    <div className="relative min-w-0">
      <Link to={`/recipe/${recipe.id}`} className="block">
        <div className="relative overflow-hidden rounded-card">
          <RecipePhoto recipe={recipe} categories={categories} className="aspect-4/3 w-full" />
          {recipe.totalTime > 0 && <Chip className="absolute bottom-2 left-2">{formatDuration(recipe.totalTime)}</Chip>}
        </div>
        <h2 className="row-title mt-2 truncate">{recipe.title}</h2>
        <p className="text-muted flex items-center gap-1 text-xs">
          <span className="truncate">{t("card.by", { name: ownerName(recipe.owner.id, recipe.owner.displayName) })}</span>
          {recipe.visibility === "household" && (
            <>
              <span aria-hidden="true">·</span>
              <VisibilityBadge iconOnly visibility="household" />
            </>
          )}
          {rating && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-accent-ink">{rating.stars}</span>
              <span>({rating.count})</span>
            </>
          )}
        </p>
      </Link>
      {onToggleSave && (
        <SaveToggle isSaved={isSaved} label={t(isSaved ? "card.unsave" : "card.save", { title: recipe.title })} onToggle={onToggleSave} />
      )}
    </div>
  );
};
