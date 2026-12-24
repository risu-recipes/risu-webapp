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
  /** Every label of the instance; the card shows the ones the viewer put on the recipe. */
  labels: Label[];
  /** Whose recipes are not named; the card says "by <name>" for everyone else's. */
  viewerId?: string;
  /** Leaves out "by <name>", e.g. on a profile where everything is by the same person. */
  hideOwner?: boolean;
  view?: RecipeView;
  /** Given while recipes are selected, when a tap selects the recipe instead of opening it. Pass the same function each time. */
  onToggle?: (recipeId: string) => void;
  isSelected?: boolean;
}

/** Memoized: a long list adds chunks of cards, and the ones already there must not be drawn again each time */
export const RecipeCard = memo(({ recipe, labels, viewerId, hideOwner, view = "cards", onToggle, isSelected = false }: RecipeCardProps) => {
  const { t } = useTranslation(["home", "common"]);
  const meta = formatRecipeMeta(recipe);
  const ownerPath = profilePath(recipe.owner);
  const byOwner = t("recipeCard.by", { name: ownerName(recipe.owner.id, recipe.owner.displayName) });
  // Your own rating on your recipes, the community's on others'
  const rating = formatRating(shownRating(recipe, viewerId));
  // Level, then whatever applies: owner, labels, rating, not public
  const metaParts = [
    meta.level && { key: "level", node: <span>{meta.level}</span> },
    recipe.owner.id !== viewerId && !hideOwner && {
      key: "owner",
      // Beside the card's link, not inside it: a link cannot hold another link. A row, and a card to select, is one as a whole
      node: ownerPath && view === "cards" && !onToggle ? <Link to={ownerPath} className="truncate">{byOwner}</Link> : <span className="truncate">{byOwner}</span>,
    },
    ...labelsOfRecipe(recipe, labels).map((label) => ({
      key: label.id,
      node: <LabelBadge iconOnly label={label} />,
    })),
    rating && { key: "rating", node: <span className="text-accent-ink">{rating}</span> },
    // Yours: anything not public. Someone else's: the household ones of your household, so they are not taken for public
    recipe.visibility !== "public" && (recipe.owner.id === viewerId || recipe.visibility === "household") && {
      key: "visibility",
      node: <VisibilityBadge iconOnly visibility={recipe.visibility} />,
    },
  ].filter((part) => !!part);
  const Item = view === "cards" ? RecipeTile : RecipeRow;
  return <Item recipe={recipe} categories={recipe.categories} time={meta.total || undefined} meta={metaParts} check={onToggle && { isSelected, onToggle }} />;
});
