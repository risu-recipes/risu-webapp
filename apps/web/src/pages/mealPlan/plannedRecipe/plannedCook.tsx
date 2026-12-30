import type { FC } from "react";
import { PageLoading } from "@/components/loading/pageLoading";
import { CommunityCookSession } from "@/pages/communityRecipe/communityCookSession";
import { PlannedRecipeError } from "./plannedRecipeError";
import { usePlannedRecipe } from "./usePlannedRecipe";

export const PlannedCook: FC = () => {
  const { path, makeCopy, remote, recipe, error, isLoading, retry } = usePlannedRecipe();
  if (isLoading) return <PageLoading />;
  if (!recipe || !remote) return <PlannedRecipeError error={error} onRetry={retry} />;
  return <CommunityCookSession recipe={recipe} remote={remote} path={path} makeCopy={makeCopy} />;
};
