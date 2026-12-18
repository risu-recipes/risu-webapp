import type { Recipe } from "../../models/recipe";
import { useCallback, useMemo } from "react";
import { getSharedRecipe } from "../../api/shareLinks";
import { useAsync } from "../../hooks/useAsync";
import { sharedErrorOf, sharedToRecipe } from "../../utils/share/sharedRecipe";

/** The recipe behind a share link, ready for the recipe page parts; `error` says whether the link is dead or loading failed. */
export function useSharedRecipe(token: string) {
  const load = useCallback(() => getSharedRecipe(token), [token]);
  const { data, error, isLoading, retry } = useAsync(load);
  const recipe = useMemo<Recipe | null>(() => (data ? sharedToRecipe(data) : null), [data]);
  return {
    recipe,
    shared: data ?? null,
    isLoading,
    error: error === undefined ? null : sharedErrorOf(error),
    retry,
  };
}
