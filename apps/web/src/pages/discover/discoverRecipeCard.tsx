import type { RecipeSummary } from "@risu/shared/recipe";
import type { FC } from "react";
import type { RecipeView } from "@/hooks/useRecipeView";
import type { RecipeCategory } from "@/models/recipe";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { VisibilityBadge } from "@/components/badges/visibilityBadge/visibilityBadge";
import { SaveToggle } from "@/components/buttons/saveToggle/saveToggle";
import { AddToCollectionSheet } from "@/components/collection/addToCollection/addToCollectionSheet";
import { RecipeRow } from "@/components/recipe/recipeRow/recipeRow";
import { RecipeTile } from "@/components/recipe/recipeTile/recipeTile";
import { ownerName } from "@/utils/ownerName";
import { communityRating } from "@/utils/recipeUtils/communityRating";
import { formatDuration } from "@/utils/recipeUtils/recipeFacts";

interface DiscoverRecipeCardProps {
  view: RecipeView;
  recipe: RecipeSummary;
  categories: RecipeCategory[];
  isSaved: boolean;
  /** Given when the viewer can save the recipe (not for visitors, own or household recipes): the bookmark opens the "Save to" sheet and this hears each change of the saved state */
  onSavedChange?: (saved: boolean) => void;
}

/** A public (or household) recipe as a card or a row: photo, time, owner, a house for household ones and the community rating, with a bookmark that opens the "Save to" sheet. */
export const DiscoverRecipeCard: FC<DiscoverRecipeCardProps> = ({ view, recipe, categories, isSaved, onSavedChange }) => {
  const { t } = useTranslation("community");
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const rating = communityRating(recipe.community);
  const meta = [
    { key: "owner", node: <span className="truncate">{t("card.by", { name: ownerName(recipe.owner.id, recipe.owner.displayName) })}</span> },
    recipe.visibility === "household" && { key: "visibility", node: <VisibilityBadge iconOnly visibility="household" /> },
    rating && {
      key: "rating",
      node: (
        <>
          <span className="text-accent-ink shrink-0 whitespace-nowrap">{rating.stars}</span>
          <span>({rating.count})</span>
        </>
      ),
    },
  ].filter((part) => !!part);
  const Item = view === "cards" ? RecipeTile : RecipeRow;
  return (
    <>
      <Item
        recipe={recipe}
        categories={categories}
        time={recipe.totalTime > 0 ? formatDuration(recipe.totalTime) : undefined}
        meta={meta}
        action={onSavedChange && <SaveToggle opensSheet isSaved={isSaved} label={t("card.saveTo", { title: recipe.title })} onToggle={() => setIsSheetOpen(true)} />}
      />
      {onSavedChange && <AddToCollectionSheet recipeId={recipe.id} save={{ saved: isSaved, onChanged: onSavedChange }} isOpen={isSheetOpen} onOpenChange={setIsSheetOpen} />}
    </>
  );
};
