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
 * What the home list shows: for a user their own, their household's and their saved recipes (saved ones
 * that are gone come as `stubs`), loaded with one request; visitors get the public ones. The list of an earlier load in
 * this session shows at once while it is loaded again, so coming back from a recipe does not wait. Reloads when the viewer
 * changes (responses for a previous viewer are ignored) and when the viewer joined or left a household.
 * When a recipe in the list changed on another device only that entry is read again and replaced; anything
 * else (a recipe not in the list, one that is gone or no longer readable) loads the whole list again, once for many
 * such changes in a row.
 */
export function useLibrary() {
  const { user, isLoading: isAuthLoading } = useAuth();
  const { changedRecipes, recipeResyncs, membership, deletedRecipeIds } = useLive();
  // Joining or leaving a household changes which recipes are visible; a resync means changes may have been missed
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
  // Taken once per viewer: an entry that changes meanwhile is put into the remembered list, too, but shown through `replaced`
  const earlier = useMemo(() => (isAuthLoading ? undefined : rememberedLibrary({ userId, membership })), [isAuthLoading, userId, membership]);
  const data = loaded ?? earlier;

  // Entries read again after a change, shown instead of the loaded ones until the next load brings the list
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
