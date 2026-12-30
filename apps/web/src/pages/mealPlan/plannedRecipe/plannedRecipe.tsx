import type { PlannedRecipeView } from "@risu/shared/mealPlan";
import type { FC } from "react";
import type { Recipe } from "@/models/recipe";
import { isSourceKey } from "@risu/shared/source";
import { useTranslation } from "react-i18next";
import { RecipeLoading } from "@/components/loading/recipeLoading";
import { Notice } from "@/components/states/notice/notice";
import { useCommunityCopy } from "@/hooks/useCommunityCopy";
import { CommunityRecipePage } from "@/pages/communityRecipe/communityRecipePage";
import { PlannedRecipeError } from "./plannedRecipeError";
import { usePlannedRecipe } from "./usePlannedRecipe";

interface LoadedRecipeProps {
  recipe: Recipe;
  remote: PlannedRecipeView;
  path: string;
  makeCopy: Parameters<typeof useCommunityCopy>[1];
}

const LoadedRecipe: FC<LoadedRecipeProps> = ({ recipe, remote, path, makeCopy }) => {
  const { t } = useTranslation("mealPlan");
  const copy = useCommunityCopy(remote.myCopyId, makeCopy);
  return (
    <CommunityRecipePage
      recipe={recipe}
      remote={remote}
      copy={copy}
      cookPath={`${path}/cook`}
      canReport={remote.isInDiscover && !isSourceKey(remote.server.key)}
      notice={!remote.isInDiscover && !copy.hasCopy && <Notice>{t("planned.notInDiscover")}</Notice>}
    />
  );
};

export const PlannedRecipe: FC = () => {
  const { path, makeCopy, remote, recipe, error, isLoading, retry } = usePlannedRecipe();
  if (isLoading) return <RecipeLoading />;
  if (!recipe || !remote) return <PlannedRecipeError error={error} onRetry={retry} />;
  return <LoadedRecipe key={path} recipe={recipe} remote={remote} path={path} makeCopy={makeCopy} />;
};
