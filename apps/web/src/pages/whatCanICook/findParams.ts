import type { CookScope } from "@risu/shared/cook";
import { maxSimilarPicks, parseSimilarPicks } from "@risu/shared/cook";
import { maxHaveFoods, parseHaveFoods } from "@risu/shared/foods/pantry";

/** What a search starts from: foods at home, or recipes someone likes */
export type FindStart = "foods" | "recipes";

/**
 * Everything "What can I cook?" shows, kept in the address (`/what-can-i-cook?foods=egg,spinach`,
 * `/what-can-i-cook/results?start=recipes&recipes=...&from=everyone`), so reload, back and links work
 */
export interface FindParams {
  start: FindStart;
  foods: string[];
  recipes: string[];
  /** Whose recipes: your library, or with `everyone` (the switch "Include recipes from Discover") the public ones too */
  from: CookScope;
  /** The text typed above the recipes to pick from */
  search: string;
}

/** How many foods or recipes can be picked: what the server searches with, and what is read back from the address */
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

/** The query of the address, with only what differs from an empty start */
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

/** The results for recipes like the given one ("See all" on its page), everyone's included as in the row there */
export const similarResultsPath = (recipeId: string): string => findResultsPath + findSearchOf({ start: "recipes", recipes: [recipeId], from: "everyone" });

/** The link to a recipe from the results: it shows what you have of it and what is missing */
export const haveRecipePath = (recipeId: string, foods: readonly string[]): string => `/recipe/${recipeId}?${new URLSearchParams({ have: foods.join(",") })}`;

/** `picks` with the id added at the end, or without it when it was in there */
export const toggled = (picks: readonly string[], id: string): string[] => (picks.includes(id) ? picks.filter((pick) => pick !== id) : [...picks, id]);
