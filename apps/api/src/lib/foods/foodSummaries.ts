import type { Food } from "@risu/shared/foods/foodData";
import type { ByFoodLanguage } from "@risu/shared/foods/foodLanguage";
import type { DbCtx } from "../../context";
import type { Catalog } from "./catalog";
import { mapNames, searchFoods, searchNameAndWords } from "@risu/shared/foods/search";
import { getCatalog } from "./catalog";
import { foodUsage } from "./recipeFoods";

/** A food as the food tools show it: its name in each language it has one in, its aisle and its broader food */
export interface FoodSummary {
  id: string;
  names: ByFoodLanguage<string>;
  aisle: Food["aisle"];
  parent: string | null;
  /** The spelling the search found it by, when that is not its name */
  alsoKnownAs?: string;
}

const summaryOf = (food: Food, alsoKnownAs?: string): FoodSummary => ({
  id: food.id,
  names: mapNames(food.names, ({ name }) => name),
  aisle: food.aisle,
  parent: food.parent,
  ...(alsoKnownAs ? { alsoKnownAs } : {}),
});

export const maxFoodSearchResults = 20;

/** Foods for a search text, best first, as the editor's food sheet finds them */
export function searchFoodSummaries(ctx: DbCtx, text: string, language: string | undefined): FoodSummary[] {
  const catalog = getCatalog(ctx);
  const { uses } = foodUsage(ctx);
  return searchFoods(catalog.foods, text, { language, limit: maxFoodSearchResults, usesOf: (food) => uses.get(food.id) ?? 0 }).map(({ food, alsoKnownAs }) => summaryOf(food, alsoKnownAs));
}

/** Foods an unlinked name may mean: the search for the whole name, then for its words from the last one */
export function candidateFoods(catalog: Catalog, name: string, language: string | undefined, limit = 3): FoodSummary[] {
  return searchNameAndWords(catalog.foods, name, { language, limit }).map(({ food, alsoKnownAs }) => summaryOf(food, alsoKnownAs));
}
