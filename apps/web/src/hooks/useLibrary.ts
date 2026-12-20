import type { RecipeStub, RecipeSummary } from "@risu/shared/recipe";
import type { RecipeOverview } from "../models/recipe";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { listAllDiscover } from "../api/discover";
import { listLibrary } from "../api/library";
import { getRecipe } from "../api/recipes";
import { useAuth } from "../contexts/authContext";
import { useLive } from "../contexts/liveContext";
import { summaryOf } from "../utils/recipeUtils/library";
import { withCategories } from "../utils/recipeUtils/recipeCategories";
import { useAsync } from "./useAsync";
import { useCategories } from "./useCategories";
import { waitForAuth } from "./waitForAuth";

const NO_STUBS: RecipeStub[] = [];

/**
 * What the home list shows: for a user their own, their household's and their saved recipes (saved ones
 * that are gone come as `stubs`), loaded with one request; visitors get the public ones. Reloads when the viewer
 * changes (responses for a previous viewer are ignored) and when the viewer joined or left a household.
 * When a recipe in the list changed on another device only that entry is read again and replaced; anything
 * else (a recipe not in the list, one that is gone or no longer readable) loads the whole list again.
 */
export function useLibrary() {
  const { user, isLoading: isAuthLoading } = useAuth();
  const { changedRecipes, recipeResyncs, membership } = useLive();
  const [reloads, setReloads] = useState(0);
  // Joining or leaving a household changes which recipes are visible; a resync means changes may have been missed
  const version = recipeResyncs + membership + reloads;
  const categories = useCategories();
  const userId = user?.id;
  const load = useCallback(() => {
    if (isAuthLoading) return waitForAuth();
    return userId ? listLibrary() : listAllDiscover().then((recipes) => ({ recipes, stubs: NO_STUBS }));
  }, [isAuthLoading, userId]);
  const { data, error, isLoading, retry } = useAsync(load, version);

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
      setReloads((count) => count + 1);
      return;
    }
    for (const id of changed) {
      getRecipe(id).then(
        (recipe) => setReplaced((current) => ({ base, entries: { ...(current.base === base ? current.entries : {}), [id]: summaryOf(recipe) } })),
        () => setReloads((count) => count + 1)
      );
    }
  }, [changedRecipes, userId]);

  const recipes = useMemo<RecipeOverview[]>(() => {
    const entries = replaced.base === data ? replaced.entries : {};
    return (data?.recipes ?? []).map((recipe) => withCategories(categories)(entries[recipe.id] ?? recipe));
  }, [data, replaced, categories]);
  return { recipes, stubs: data?.stubs ?? NO_STUBS, isLoading, isError: error !== undefined, retry };
}
