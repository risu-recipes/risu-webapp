import { useCallback, useMemo } from "react";
import { useParams } from "react-router";
import { copyPlannedRecipe, getPlannedRecipe } from "@/api/mealPlan";
import { useAsync } from "@/hooks/useAsync";
import { useCategories } from "@/hooks/useCategories";
import { communityToRecipe } from "@/utils/recipeUtils/communityRecipe";
import { plannedRecipePath } from "../utils/entryRecipe";

/** The recipe from elsewhere the plan keeps, by the id of its copy in the address */
export function usePlannedRecipe() {
  const { id = "" } = useParams();
  const categories = useCategories();
  const load = useCallback(() => getPlannedRecipe(id), [id]);
  const { data, error, isLoading, retry } = useAsync(load);
  const recipe = useMemo(() => (data ? communityToRecipe(data, categories) : null), [data, categories]);
  return { path: plannedRecipePath(id), makeCopy: () => copyPlannedRecipe(id), remote: data ?? null, recipe, error, isLoading, retry };
}
