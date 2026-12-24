import type { FC } from "react";
import type { Cooked } from "../../../hooks/useCooked";
import type { Recipe } from "../../../models/recipe";
import { CategoryBadge } from "../../../components/categoryBadge/categoryBadge";
import { LabelBadge } from "../../../components/labelBadge/labelBadge";
import { VisibilityBadge } from "../../../components/visibilityBadge/visibilityBadge";
import { VisitorLoginTile } from "../../../components/visitorLoginTile/visitorLoginTile";
import { useAuth } from "../../../contexts/authContext";
import { useLabels } from "../../../hooks/useLabels";
import { labelsOfRecipe } from "../../../utils/recipeUtils/recipeLabelList";
import { RatingRow } from "../community/ratingRow";
import { RecipeOrigin } from "../community/recipeOrigin";
import { CookedCount } from "../recipeFacts/cookedCount";
import { RecipeFacts } from "../recipeFacts/recipeFacts";
import { RecipeOwner } from "../recipeOwner/recipeOwner";
import { RecipeSources } from "../recipeSources/recipeSources";

interface RecipeInfoProps {
  recipe: Recipe;
  /** How often it was cooked; shown to signed-in viewers */
  cooked: Cooked;
  /** Reloads the recipe after the viewer changed something on it. */
  onChanged: () => void;
}

/** Title, owner, the line of facts, description, categories and labels, sources, and the viewer's own rating of someone else's recipe. */
export const RecipeInfo: FC<RecipeInfoProps> = ({ recipe, cooked, onChanged }) => {
  const { user } = useAuth();
  const { labels } = useLabels();
  const isOwner = recipe.owner.id === user?.id;
  const recipeLabels = labelsOfRecipe(recipe, labels);
  const showsVisibility = recipe.visibility !== "public" && (isOwner || recipe.visibility === "household");
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-2">
        <h1 className="hero-title">{recipe.title}</h1>
        {!isOwner && <RecipeOwner owner={recipe.owner} />}
        {isOwner && recipe.basedOn && <RecipeOrigin origin={recipe.basedOn} />}
      </div>
      <RecipeFacts recipe={recipe} isOwner={isOwner}>
        {user && <CookedCount cooked={cooked} />}
      </RecipeFacts>
      {recipe.description && (
        <p className="hint">{recipe.description}</p>
      )}
      {(recipe.categories.length > 0 || recipeLabels.length > 0 || showsVisibility) && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          {recipe.categories.map((category) => (
            <CategoryBadge key={category.id} category={category} />
          ))}
          {recipeLabels.map((label) => (
            <LabelBadge key={label.id} label={label} />
          ))}
          {showsVisibility && <VisibilityBadge visibility={recipe.visibility} />}
        </div>
      )}
      <RecipeSources sources={recipe.sources} />
      {!isOwner && user && recipe.visibility === "public" && <RatingRow recipe={recipe} onChanged={onChanged} />}
      {!user && <VisitorLoginTile />}
    </div>
  );
};
