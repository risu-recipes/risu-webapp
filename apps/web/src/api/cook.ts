import type { CookResults, CookScope, CookSuggestions, SimilarRecipes } from "@risu/shared/cook";
import type { Staples } from "@risu/shared/foods/pantry";
import { request } from "./client";

/** Recipes for the foods you have, grouped by how many foods they miss */
export function getCookResults(foodIds: readonly string[], scope: CookScope): Promise<CookResults> {
  return request("/cook", { query: { foods: foodIds.join(","), scope } });
}

/** The foods recipes use most, for starting a search */
export function getCookSuggestions(): Promise<CookSuggestions> {
  return request("/cook/suggestions");
}

/** The recipes most like the given ones; visitors get public ones, while they may see any */
export function getSimilarRecipes(recipeIds: readonly string[], options: { scope?: CookScope; limit?: number } = {}): Promise<SimilarRecipes> {
  return request("/cook/similar", { query: { recipes: recipeIds.join(","), ...options } });
}

/** What is always at home: the household's while you are in one */
export function getStaples(): Promise<Staples> {
  return request("/staples");
}

export function saveStaples(foodIds: readonly string[]): Promise<Staples> {
  return request("/staples", { method: "PUT", body: { foodIds } });
}
