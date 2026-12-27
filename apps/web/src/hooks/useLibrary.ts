import type { RecipeSummary } from "@risu/shared/recipe";
import type { RecipeOverview } from "../models/recipe";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getRecipe } from "../api/recipes";
import { useAuth } from "../contexts/authContext";
import { useLive } from "../contexts/liveContext";
import { summaryOf } from "../utils/recipeUtils/library";
import { withCategories } from "../utils/recipeUtils/recipeCategories";
import { loadLibrary, NO_STUBS, rememberedLibrary, rememberRecipe } from "../utils/recipeUtils/rememberedLibrary";
import { useAsync } from "./useAsync";
import { useCategories } from "./useCategories";
import { useCoalescedCall } from "./useCoalescedCall";
import { waitForAuth } from "./waitForAuth";

/**
 * Own, household and saved recipes (gone ones as `stubs`); public for visitors. Cached list shows while
 * reloading. A change to a listed recipe re-reads only it, else the whole list, batched.
 */
export function useLibrary() {
  const { user, isLoading: isAuthLoading } = useAuth();
  const { changedRecipes, recipeResyncs, membership, deletedRecipeIds } = useLive();
  // Household changes alter visibility; a resync means changes may have been missed
  const version = recipeResyncs + membership;
  const categories = useCategories();
  const userId = user?.id;
  const membershipRef = useRef(membership);
  membershipRef.current = membership;
  const load = useCallback(
    () => (isAuthLoading ? waitForAuth() : loadLibrary({ userId, membership: membershipRef.current })),
    [isAuthLoading, userId]
  );
  const { data: loaded, error, isLoading, retry, reload } = useAsync(load, version);
  const reloadSoon = useCoalescedCall(reload);
  // Taken once per viewer: later changes go into the cache but show through `replaced`
  const earlier = useMemo(() => (isAuthLoading ? undefined : rememberedLibrary({ userId, membership })), [isAuthLoading, userId, membership]);
  const data = loaded ?? earlier;

  // Re-read entries, shown until the next load brings the list
  const [replaced, setReplaced] = useState<{ base: typeof data; entries: Record<string, RecipeSummary> }>({ base: undefined, entries: {} });
  const seenChangesRef = useRef(changedRecipes);
  const dataRef = useRef(data);
  dataRef.current = data;
  useEffect(() => {
    const changed = Object.keys(changedRecipes).filter((id) => changedRecipes[id] !== seenChangesRef.current[id]);
    seenChangesRef.current = changedRecipes;
    if (changed.length === 0 || !userId) return;
    const base = dataRef.current;
    const known = new Set(base?.recipes.map((recipe) => recipe.id));
    if (!base || changed.some((id) => !known.has(id))) {
      reloadSoon();
      return;
    }
    for (const id of changed) {
      getRecipe(id).then((recipe) => {
        // An answer from before a reload is older than the list on screen
        if (dataRef.current !== base) return;
        rememberRecipe(recipe, userId);
        setReplaced((current) => ({ base, entries: { ...(current.base === base ? current.entries : {}), [id]: summaryOf(recipe) } }));
      }, reloadSoon);
    }
  }, [changedRecipes, userId, reloadSoon]);

  const recipes = useMemo<RecipeOverview[]>(() => {
    const entries = replaced.base === data ? replaced.entries : {};
    const gone = new Set(deletedRecipeIds);
    return (data?.recipes ?? []).filter(({ id }) => !gone.has(id)).map((recipe) => withCategories(categories)(entries[recipe.id] ?? recipe));
  }, [data, replaced, deletedRecipeIds, categories]);
  return { recipes, stubs: data?.stubs ?? NO_STUBS, isLoading: isLoading && !data, isError: error !== undefined && !data, retry, reload };
}
