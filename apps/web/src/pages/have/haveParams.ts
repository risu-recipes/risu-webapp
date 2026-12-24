import type { CookScope } from "@risu/shared/cook";
import { parseHaveFoods } from "@risu/shared/foods/pantry";

/** What "What I have" shows, kept in the URL (`/?view=have&foods=egg,spinach&from=everyone&category=...`) */
export interface HaveParams {
  foods: string[];
  scope: CookScope;
  /** A category id, null for all */
  category: string | null;
}

export const haveView = "have";

export function haveParamsOf(search: URLSearchParams): HaveParams {
  return {
    foods: parseHaveFoods(search.get("foods")),
    scope: search.get("from") === "everyone" ? "everyone" : "mine",
    category: search.get("category") || null,
  };
}

export function haveSearchOf({ foods, scope, category }: HaveParams): URLSearchParams {
  const search = new URLSearchParams({ view: haveView });
  if (foods.length > 0) search.set("foods", foods.join(","));
  if (scope === "everyone") search.set("from", scope);
  if (category) search.set("category", category);
  return search;
}

/** The link to a recipe from the results: it shows what you have of it and what is missing */
export const haveRecipePath = (recipeId: string, foods: readonly string[]): string => `/recipe/${recipeId}?${new URLSearchParams({ have: foods.join(",") })}`;
