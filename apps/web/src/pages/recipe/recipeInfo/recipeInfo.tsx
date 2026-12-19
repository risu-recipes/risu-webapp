import type { FC } from "react";
import type { Recipe } from "../../../models/recipe";
import { LabelBadge } from "../../../components/labelBadge/labelBadge";
import { RecipeCategoryChip } from "../../../components/recipeCategoryChip/recipeCategoryChip";
import { VisibilityBadge } from "../../../components/visibilityBadge/visibilityBadge";
import { VisitorLoginTile } from "../../../components/visitorLoginTile/visitorLoginTile";
import { useAuth } from "../../../contexts/authContext";
import { useLabels } from "../../../hooks/useLabels";
import { labelsOfRecipe } from "../../../utils/recipeUtils/recipeLabelList";
import { RatingTile } from "../community/ratingTile";
import { RecipeOrigin } from "../community/recipeOrigin";
import { RecipeOwner } from "../recipeOwner/recipeOwner";
import { RecipeSources } from "../recipeSources/recipeSources";
import { CookedTile } from "../recipeStats/cookedTile";
import { RecipeStats } from "../recipeStats/recipeStats";

interface RecipeInfoProps {
  recipe: Recipe;
  /** Reloads the recipe after the viewer changed something on it. */
  onChanged: () => void;
}

/** Categories, labels, title, owner, description, sources and stats. */
export const RecipeInfo: FC<RecipeInfoProps> = ({ recipe, onChanged }) => {
  const { user } = useAuth();
  const { labels } = useLabels();
  const isOwner = recipe.owner.id === user?.id;
  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {recipe.categories.map((category) => (
            <RecipeCategoryChip key={category.id} category={category} />
          ))}
          {recipe.visibility !== "public" && (isOwner || recipe.visibility === "household") && (
            <VisibilityBadge visibility={recipe.visibility} />
          )}
          {labelsOfRecipe(recipe, labels).map((label) => (
            <LabelBadge key={label.id} label={label} />
          ))}
        </div>
        <h1 className="hero-title">{recipe.title}</h1>
        {!isOwner && <RecipeOwner owner={recipe.owner} />}
        {isOwner && recipe.basedOn && <RecipeOrigin origin={recipe.basedOn} />}
      </div>
      {recipe.description && (
        <p className="hint">{recipe.description}</p>
      )}
      <RecipeSources sources={recipe.sources} />
      <RecipeStats recipe={recipe} isOwner={isOwner} />
      {user
        ? (
            <div className="flex flex-col gap-2">
              {!isOwner && recipe.visibility === "public" && <RatingTile recipe={recipe} onChanged={onChanged} />}
              <CookedTile recipeId={recipe.id} />
            </div>
          )
        : <VisitorLoginTile />}
    </div>
  );
};
