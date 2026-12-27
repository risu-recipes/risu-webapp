import type { CookScope } from "@risu/shared/cook";
import { maxSimilarPicks, parseSimilarPicks } from "@risu/shared/cook";
import { maxHaveFoods, parseHaveFoods } from "@risu/shared/foods/pantry";

export type FindStart = "foods" | "recipes";

/** Kept in the address, so reload, back and links work */
export interface FindParams {
  start: FindStart;
  foods: string[];
  recipes: string[];
  /** `everyone` ("Include recipes from Discover") adds the public ones */
  from: CookScope;
  /** The text typed above the recipes to pick from */
  search: string;
}

/** This is also the most the server searches with and the most read back from the address */
export const maxPicks = { foods: maxHaveFoods, recipes: maxSimilarPicks };

export const findPath = "/what-can-i-cook";
export const findResultsPath = `${findPath}/results`;

export function findParamsOf(search: URLSearchParams): FindParams {
  return {
    start: search.get("start") === "recipes" ? "recipes" : "foods",
    foods: parseHaveFoods(search.get("foods")),
    recipes: parseSimilarPicks(search.get("recipes")),
    from: search.get("from") === "everyone" ? "everyone" : "mine",
    search: search.get("q") ?? "",
  };
}

/** Only what differs from an empty start */
export function findSearchOf({ start, foods, recipes, from, search }: Partial<FindParams>): string {
  const query = new URLSearchParams();
  if (start === "recipes") query.set("start", start);
  if (foods?.length) query.set("foods", foods.join(","));
  if (recipes?.length) query.set("recipes", recipes.join(","));
  if (from === "everyone") query.set("from", from);
  if (search) query.set("q", search);
  const text = query.toString();
  return text && `?${text}`;
}

/** Includes everyone's, as the row on the recipe page does */
export const similarResultsPath = (recipeId: string): string => findResultsPath + findSearchOf({ start: "recipes", recipes: [recipeId], from: "everyone" });

export const haveRecipePath = (recipeId: string, foods: readonly string[]): string => `/recipe/${recipeId}?${new URLSearchParams({ have: foods.join(",") })}`;

export const toggled = (picks: readonly string[], id: string): string[] => (picks.includes(id) ? picks.filter((pick) => pick !== id) : [...picks, id]);
