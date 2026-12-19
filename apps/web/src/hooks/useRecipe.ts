import type { Recipe } from "../models/recipe";
import { useCallback, useMemo, useState } from "react";
import { isApiRequestError } from "../api/client";
import { getRecipe } from "../api/recipes";
import { useAuth } from "../contexts/authContext";
import { useLive } from "../contexts/liveContext";
import { withCategories } from "../utils/recipeUtils/recipeCategories";
import { useAsync } from "./useAsync";
import { useCategories } from "./useCategories";

/** Why a recipe is unavailable: it does not exist, the viewer may not read it, or loading failed. */
export type RecipeError = "not-found" | "private" | "failed";

const waitForAuth = () => new Promise<never>(() => {});

/** The API answers 404 for a recipe a viewer may not read, so only a visitor can still hope to see it by logging in */
export function recipeErrorOf(error: unknown, isLoggedIn: boolean): RecipeError {
  if (isApiRequestError(error)) {
    if (error.status === 401 || error.status === 403) return "private";
    if (error.status === 404) return isLoggedIn ? "not-found" : "private";
  }
  return "failed";
}

/**
 * One recipe. Reloads when the viewer changes, since what they may read
 * depends on it, and when it changed on another device; responses for a previous viewer are ignored.
 */
export function useRecipe(id: string) {
  const { user, isLoading: isAuthLoading } = useAuth();
  const { recipes: version } = useLive();
  const categories = useCategories();
  const userId = user?.id;
  const load = useCallback(
    () => (!id ? Promise.resolve(null) : isAuthLoading ? waitForAuth() : getRecipe(id)),
    // userId is no input of the request, but changes what it returns
    // eslint-disable-next-line react/exhaustive-deps
    [id, isAuthLoading, userId]
  );
  const [reloads, setReloads] = useState(0);
  const { data, error, isLoading, retry } = useAsync(load, version + reloads);
  const recipe = useMemo<Recipe | null>(() => (data ? withCategories(categories)(data) : null), [data, categories]);

  const recipeError: RecipeError | null =
    error !== undefined ? recipeErrorOf(error, userId !== undefined) : !isLoading && !recipe ? "not-found" : null;

  /** Loads the recipe again after a change made here, keeping the page as it is until the new one arrives */
  const reload = useCallback(() => setReloads((count) => count + 1), []);

  return { recipe, isLoading, error: recipeError, retry, reload };
}
