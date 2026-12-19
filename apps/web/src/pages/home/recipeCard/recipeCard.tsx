import type { Label } from "@risu/shared/label";
import type { FC } from "react";
import type { RecipeOverview } from "../../../models/recipe";
import { Chip } from "@heroui/react";
import { Fragment } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { LabelBadge } from "../../../components/labelBadge/labelBadge";
import { RecipePhoto } from "../../../components/recipePhoto/recipePhoto";
import { VisibilityBadge } from "../../../components/visibilityBadge/visibilityBadge";
import { ownerName } from "../../../utils/ownerName";
import { profilePath } from "../../../utils/profile/profilePath";
import { shownRating } from "../../../utils/recipeUtils/library";
import { labelsOfRecipe } from "../../../utils/recipeUtils/recipeLabelList";
import { formatRating, formatRecipeMeta } from "../../../utils/recipeUtils/recipeLabels";

interface RecipeCardProps {
  recipe: RecipeOverview;
  /** Every label of the instance; the card shows the ones the viewer put on the recipe. */
  labels: Label[];
  /** Whose recipes are not named; the card says "by <name>" for everyone else's. */
  viewerId?: string;
  /** Leaves out "by <name>", e.g. on a profile where everything is by the same person. */
  hideOwner?: boolean;
}

export const RecipeCard: FC<RecipeCardProps> = ({ recipe, labels, viewerId, hideOwner }) => {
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
      // Beside the card's link, not inside it: a link cannot hold another link
      node: ownerPath ? <Link to={ownerPath} className="truncate">{byOwner}</Link> : <span className="truncate">{byOwner}</span>,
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
  return (
    <div className="min-w-0">
      <Link to={`/recipe/${recipe.id}`} className="block">
        <div className="relative overflow-hidden rounded-card">
          <RecipePhoto
            recipe={recipe}
            categories={recipe.categories}
            className="aspect-4/3 w-full"
          />
          {meta.total && <Chip className="absolute bottom-2 left-2">{meta.total}</Chip>}
        </div>
        <h2 className="row-title mt-2 truncate">{recipe.title}</h2>
      </Link>
      <p className="text-muted flex items-center gap-1 text-xs">
        {metaParts.map(({ key, node }, index) => (
          <Fragment key={key}>
            {index > 0 && <span aria-hidden="true">·</span>}
            {node}
          </Fragment>
        ))}
      </p>
    </div>
  );
};
