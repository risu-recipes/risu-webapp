import type { Label } from "@risu/shared/label";
import type { RecipeView } from "@/hooks/useRecipeView";
import type { RecipeOverview } from "@/models/recipe";
import { memo } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { LabelBadge } from "@/components/badges/labelBadge/labelBadge";
import { VisibilityBadge } from "@/components/badges/visibilityBadge/visibilityBadge";
import { ownerName } from "@/utils/ownerName";
import { profilePath } from "@/utils/profile/profilePath";
import { shownRating } from "@/utils/recipeUtils/library";
import { formatRating, formatRecipeMeta } from "@/utils/recipeUtils/recipeFacts";
import { labelsOfRecipe } from "@/utils/recipeUtils/recipeLabelList";
import { RecipeRow } from "../recipeRow/recipeRow";
import { RecipeTile } from "../recipeTile/recipeTile";

interface RecipeCardProps {
  recipe: RecipeOverview;
  /** The card shows only those the viewer put on the recipe */
  labels: Label[];
  /** The viewer's own recipes show no "by <name>" */
  viewerId?: string;
  hideOwner?: boolean;
  view?: RecipeView;
  /** Pass the same function each time (the card is memoized) */
  onToggle?: (recipeId: string) => void;
  isSelected?: boolean;
}

/** Memoized so existing cards are not redrawn as a long list adds chunks */
export const RecipeCard = memo(({ recipe, labels, viewerId, hideOwner, view = "cards", onToggle, isSelected = false }: RecipeCardProps) => {
  const { t } = useTranslation(["home", "common"]);
  const meta = formatRecipeMeta(recipe);
  const ownerPath = profilePath(recipe.owner);
  const byOwner = t("recipeCard.by", { name: ownerName(recipe.owner.id, recipe.owner.displayName) });
  const rating = formatRating(shownRating(recipe, viewerId));
  const metaParts = [
    meta.level && { key: "level", node: <span>{meta.level}</span> },
    recipe.owner.id !== viewerId && !hideOwner && {
      key: "owner",
      // Not a nested link; rows and selectable cards are one link or checkbox as a whole
      node: ownerPath && view === "cards" && !onToggle ? <Link to={ownerPath} className="truncate">{byOwner}</Link> : <span className="truncate">{byOwner}</span>,
    },
    ...labelsOfRecipe(recipe, labels).map((label) => ({
      key: label.id,
      node: <LabelBadge iconOnly label={label} />,
    })),
    rating && { key: "rating", node: <span className="text-accent-ink">{rating}</span> },
    // Shown on the viewer's own recipes that are not public, and on others' household recipes, so they are not taken
    // for public
    recipe.visibility !== "public" && (recipe.owner.id === viewerId || recipe.visibility === "household") && {
      key: "visibility",
      node: <VisibilityBadge iconOnly visibility={recipe.visibility} />,
    },
  ].filter((part) => !!part);
  const Item = view === "cards" ? RecipeTile : RecipeRow;
  return <Item recipe={recipe} categories={recipe.categories} time={meta.total || undefined} meta={metaParts} check={onToggle && { isSelected, onToggle }} />;
});
