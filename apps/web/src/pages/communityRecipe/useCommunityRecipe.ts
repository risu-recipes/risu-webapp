import { useCallback, useMemo } from "react";
import { useParams } from "react-router";
import { getCommunityRecipe } from "@/api/communities";
import { useAsync } from "@/hooks/useAsync";
import { useCategories } from "@/hooks/useCategories";
import { communityToRecipe } from "@/utils/recipeUtils/communityRecipe";

/** The recipe of another server the address names, as it is there right now, and ready for the parts of the recipe page. */
export function useCommunityRecipe() {
  const { key = "", id = "" } = useParams();
  const categories = useCategories();
  const load = useCallback(() => getCommunityRecipe(key, id), [key, id]);
  const { data, error, isLoading, retry } = useAsync(load);
  const recipe = useMemo(() => (data ? communityToRecipe(data, categories) : null), [data, categories]);
  return { serverKey: key, id, remote: data ?? null, recipe, error, isLoading, retry };
}
