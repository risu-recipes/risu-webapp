import type { CommunityRecipe } from "@risu/shared/community";
import type { FC } from "react";
import type { Recipe } from "@/models/recipe";
import { Waypoints } from "lucide-react";
import { Trans, useTranslation } from "react-i18next";
import { UnsuitableMark } from "@/components/badges/unsuitableMark/unsuitableMark";
import { RecipeFacts } from "../recipe/recipeFacts/recipeFacts";
import { CategoryBadge } from "../recipe/recipeInfo/categoryBadge";
import { RecipeSources } from "../recipe/recipeSources/recipeSources";

interface CommunityRecipeInfoProps {
  recipe: Recipe;
  remote: Pick<CommunityRecipe, "ownerName" | "server" | "otherCategories">;
}

/** Only names of maker and server: there is no profile to open */
export const CommunityRecipeInfo: FC<CommunityRecipeInfoProps> = ({ recipe, remote }) => {
  const { t } = useTranslation(["communities", "recipe"]);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-2">
        <h1 className="hero-title">{recipe.title}</h1>
        <p className="flex items-center gap-2 font-medium">
          <Waypoints className="text-muted size-4 shrink-0" aria-hidden />
          <span className="min-w-0 break-words">
            <Trans t={t} i18nKey="byOn" values={{ name: remote.ownerName, server: remote.server.name }} components={{ server: <span className="text-muted font-normal" /> }} />
          </span>
        </p>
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
      <RecipeSources sources={recipe.sources} />
    </div>
  );
};
