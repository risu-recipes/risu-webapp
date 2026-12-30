import type { CommunityRecipe } from "@risu/shared/community";
import type { FC } from "react";
import type { Recipe } from "@/models/recipe";
import { useTranslation } from "react-i18next";
import { UnsuitableMark } from "@/components/badges/unsuitableMark/unsuitableMark";
import { RecipeFacts } from "../recipe/recipeFacts/recipeFacts";
import { CategoryBadge } from "../recipe/recipeInfo/categoryBadge";
import { RecipeSources } from "../recipe/recipeSources/recipeSources";
import { RecipePlace } from "./recipePlace";

interface CommunityRecipeInfoProps {
  recipe: Recipe;
  remote: Pick<CommunityRecipe, "ownerName" | "server" | "originalUrl" | "otherCategories">;
}

export const CommunityRecipeInfo: FC<CommunityRecipeInfoProps> = ({ recipe, remote }) => {
  const { t } = useTranslation(["communities", "recipe"]);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-2">
        <h1 className="hero-title">{recipe.title}</h1>
        <RecipePlace remote={remote} />
      </div>
      <RecipeFacts recipe={recipe} isOwner={false} />
      <UnsuitableMark contents={recipe.unsuitable} label={t("recipe:unsuitable")} />
      {recipe.description && <p className="hint">{recipe.description}</p>}
      {(recipe.categories.length > 0 || remote.otherCategories.length > 0) && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          {recipe.categories.map((category) => <CategoryBadge key={category.id} category={category} />)}
          {remote.otherCategories.map((name) => <span key={name} className="meta-badge">{name}</span>)}
        </div>
      )}
      {/* The line at the top leads to its page already */}
      <RecipeSources sources={recipe.sources?.filter(({ url }) => url === "" || url !== remote.originalUrl)} />
    </div>
  );
};
