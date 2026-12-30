import type { FC } from "react";
import type { Cooked } from "@/hooks/useCooked";
import type { Recipe } from "@/models/recipe";
import { useTranslation } from "react-i18next";
import { VisitorLoginTile } from "@/components/auth/visitorLoginTile/visitorLoginTile";
import { LabelBadge } from "@/components/badges/labelBadge/labelBadge";
import { UnsuitableMark } from "@/components/badges/unsuitableMark/unsuitableMark";
import { VisibilityBadge } from "@/components/badges/visibilityBadge/visibilityBadge";
import { useAuth } from "@/contexts/authContext";
import { useLabels } from "@/hooks/useLabels";
import { labelsOfRecipe } from "@/utils/recipeUtils/recipeLabelList";
import { RatingRow } from "../community/ratingRow";
import { RecipeOrigin } from "../community/recipeOrigin";
import { CookedCount } from "../recipeFacts/cookedCount";
import { RecipeFacts } from "../recipeFacts/recipeFacts";
import { RecipeOwner } from "../recipeOwner/recipeOwner";
import { RecipeSources } from "../recipeSources/recipeSources";
import { CategoryBadge } from "./categoryBadge";

interface RecipeInfoProps {
  recipe: Recipe;
  /** How often it was cooked; shown to signed-in viewers */
  cooked: Cooked;
  onChanged: () => void;
}

export const RecipeInfo: FC<RecipeInfoProps> = ({ recipe, cooked, onChanged }) => {
  const { t } = useTranslation("recipe");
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
      <UnsuitableMark contents={recipe.unsuitable} label={t("unsuitable")} />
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
