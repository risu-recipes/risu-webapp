import type { CookResults, CookScope, CookSuggestions, SimilarRecipes } from "@risu/shared/cook";
import type { Staples } from "@risu/shared/foods/pantry";
import { request } from "./client";

export function getCookResults(foodIds: readonly string[], scope: CookScope): Promise<CookResults> {
  return request("/cook", { query: { foods: foodIds.join(","), scope } });
}

export function getCookSuggestions(): Promise<CookSuggestions> {
  return request("/cook/suggestions");
}

/** Visitors get public recipes, and only while public content is allowed */
export function getSimilarRecipes(recipeIds: readonly string[], options: { scope?: CookScope; limit?: number } = {}): Promise<SimilarRecipes> {
  return request("/cook/similar", { query: { recipes: recipeIds.join(","), ...options } });
}

/** The pantry basics; the household's while the user is in one */
export function getStaples(): Promise<Staples> {
  return request("/staples");
}

export function saveStaples(foodIds: readonly string[]): Promise<Staples> {
  return request("/staples", { method: "PUT", body: { foodIds } });
}
