import type { CookResults, CookScope, CookSuggestions } from "@risu/shared/cook";
import type { Staples } from "@risu/shared/foods/pantry";
import { request } from "./client";

/** Recipes for the foods you have, grouped by how many foods they miss */
export function getCookResults(foodIds: readonly string[], scope: CookScope, category?: string): Promise<CookResults> {
  return request("/cook", { query: { foods: foodIds.join(","), scope, ...(category ? { category } : {}) } });
}

/** The foods your recipes use most, for starting a search */
export function getCookSuggestions(): Promise<CookSuggestions> {
  return request("/cook/suggestions");
}

/** What is always at home: the household's while you are in one */
export function getStaples(): Promise<Staples> {
  return request("/staples");
}

export function saveStaples(foodIds: readonly string[]): Promise<Staples> {
  return request("/staples", { method: "PUT", body: { foodIds } });
}
