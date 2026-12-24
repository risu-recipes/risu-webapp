import type { Recipe } from "../models/recipe";
import { useCallback, useEffect, useMemo } from "react";
import { isApiRequestError } from "../api/client";
import { getRecipe } from "../api/recipes";
import { useAuth } from "../contexts/authContext";
import { useLive } from "../contexts/liveContext";
import { withCategories } from "../utils/recipeUtils/recipeCategories";
import { recipeVersionOf } from "../utils/recipeUtils/recipeVersion";
import { rememberRecipe } from "../utils/recipeUtils/rememberedLibrary";
import { useAsync } from "./useAsync";
import { useCategories } from "./useCategories";
import { waitForAuth } from "./waitForAuth";

/** Why a recipe is unavailable: it does not exist, the viewer may not read it, or loading failed. */
export type RecipeError = "not-found" | "private" | "failed";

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
 * depends on it, and when this recipe changed on another device (other recipes changing leave it alone); responses for a previous viewer are ignored.
 */
export function useRecipe(id: string) {
  const { user, isLoading: isAuthLoading } = useAuth();
  const version = recipeVersionOf(useLive(), id);
  const categories = useCategories();
  const userId = user?.id;
  const load = useCallback(
    () => (!id ? Promise.resolve(null) : isAuthLoading ? waitForAuth() : getRecipe(id)),
    // userId is no input of the request, but changes what it returns
    // eslint-disable-next-line react/exhaustive-deps
    [id, isAuthLoading, userId]
  );
  const { data, error, isLoading, retry, reload } = useAsync(load, version);
  const recipe = useMemo<Recipe | null>(() => (data ? withCategories(categories)(data) : null), [data, categories]);

  // Every save, rating and label ends with reading the recipe here, so the list one goes back to shows it as it is now
  useEffect(() => {
    if (data) rememberRecipe(data, userId);
  }, [data, userId]);

  const recipeError: RecipeError | null =
    error !== undefined ? recipeErrorOf(error, userId !== undefined) : !isLoading && !recipe ? "not-found" : null;

  return { recipe, isLoading, error: recipeError, retry, reload };
}
