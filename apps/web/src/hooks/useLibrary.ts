import type { RecipeStub } from "@risu/shared/recipe";
import type { RecipeOverview } from "../models/recipe";
import { useCallback, useMemo } from "react";
import { listLibrary } from "../api/library";
import { listAllRecipes } from "../api/recipes";
import { useAuth } from "../contexts/authContext";
import { useLive } from "../contexts/liveContext";
import { withCategories } from "../utils/recipeUtils/recipeCategories";
import { useAsync } from "./useAsync";
import { useCategories } from "./useCategories";

const waitForAuth = () => new Promise<never>(() => {});
const NO_STUBS: RecipeStub[] = [];

/**
 * What the home list shows: for a user their own, their household's and their saved recipes (saved ones
 * that are gone come as `stubs`); visitors get the public ones. Reloads when the viewer changes (responses
 * for a previous viewer are ignored), when a recipe or a saved entry changed on another device and when the
 * viewer joined or left a household.
 */
export function useLibrary() {
  const { user, isLoading: isAuthLoading } = useAuth();
  const { recipes: recipeChanges, household } = useLive();
  // Joining or leaving a household changes which recipes are visible
  const version = recipeChanges + household;
  const categories = useCategories();
  const userId = user?.id;
  const load = useCallback(() => {
    if (isAuthLoading) return waitForAuth();
    return userId ? listLibrary() : listAllRecipes(["public"]).then((recipes) => ({ recipes, stubs: NO_STUBS }));
  }, [isAuthLoading, userId]);
  const { data, error, isLoading, retry } = useAsync(load, version);
  const recipes = useMemo<RecipeOverview[]>(() => (data?.recipes ?? []).map((recipe) => withCategories(recipe, categories)), [data, categories]);
  return { recipes, stubs: data?.stubs ?? NO_STUBS, isLoading, isError: error !== undefined, retry };
}
