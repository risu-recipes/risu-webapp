import type { FoodAisle } from "./foods/foodData";
import type { ParentOf } from "./foods/pantry";
import type { RecipeSummary } from "./recipe";
import { z } from "zod";
import { lineOf, maxHaveFoods, parseIdList } from "./foods/pantry";

export const cookScopes = ["mine", "everyone"] as const;
/** `mine`: your own, your household's and your saved recipes; `everyone`: the public recipes as well */
export type CookScope = (typeof cookScopes)[number];

/** Recipes missing more than this are no match, and only listed when there are few (see `CookResults.closest`) */
export const maxMissing = 2;
/** At most this many recipes per group */
export const maxCookMatches = 100;
/** With fewer matches than this, the closest other recipes are listed as well (see `CookResults.closest`) */
export const fewMatches = 5;
/** At most this many matches and closest recipes together then */
export const maxWithClosest = 10;

/** Query of `GET /api/v1/cook` */
export const cookQuerySchema = z.object({
  /** Food ids, comma separated (see `parseHaveFoods`) */
  foods: z.string().max(maxHaveFoods * 65).default(""),
  scope: z.enum(cookScopes).default("mine"),
});
export type CookQuery = z.output<typeof cookQuerySchema>;

/** A recipe you can cook with what you have, or almost */
export interface CookMatch {
  recipe: RecipeSummary;
  /** The recipe's foods that the foods you have stand for */
  uses: string[];
  /** The recipe's foods that neither what you have nor the staples stand for */
  missing: string[];
}

/** `GET /api/v1/cook` */
export interface CookResults {
  /** Nothing missing */
  ready: CookMatch[];
  /** One food missing */
  almost: CookMatch[];
  /** Two foods missing */
  twoMissing: CookMatch[];
  /** Only when the other groups together hold fewer than `fewMatches`: the recipes that use one of the foods and miss the fewest others, up to `maxWithClosest` in all */
  closest: CookMatch[];
}

export const foodGroups = ["vegetables", "protein", "dairy", "cupboard"] as const;
/** The groups the foods to tap are offered in; `protein` is "Eggs, meat and fish" */
export type FoodGroup = (typeof foodGroups)[number];

const groupOfAisle: Record<FoodAisle, FoodGroup> = {
  produce: "vegetables",
  // Mostly peas, spinach, vegetable mixes and berries
  frozen: "vegetables",
  meat: "protein",
  fish: "protein",
  dairy: "dairy",
  bakery: "cupboard",
  pantry: "cupboard",
  spices: "cupboard",
  drinks: "cupboard",
  other: "cupboard",
};

/** Foods (with their kinds) the shop keeps beside the milk that nobody would look for under "Dairy" */
const groupOfFood: Record<string, FoodGroup> = {
  "egg": "protein",
  "tofu": "protein",
  "tempeh": "protein",
  "seitan": "protein",
  "puff-pastry": "cupboard",
  "shortcrust-pastry": "cupboard",
  "filo-pastry": "cupboard",
  "pizza-dough": "cupboard",
  "fresh-yeast": "cupboard",
};

export function foodGroupOf(food: { id: string; aisle: FoodAisle }, parentOf: ParentOf): FoodGroup {
  const known = lineOf(food.id, parentOf).find((id) => id in groupOfFood);
  return known ? groupOfFood[known] : groupOfAisle[food.aisle];
}

/** How many foods of each group are offered */
export const suggestedPerGroup = 8;

/** `GET /api/v1/cook/suggestions`: the foods the recipes in reach use most, staples left out, most used first, at most `suggestedPerGroup` per group */
export interface CookSuggestions {
  foodIds: string[];
}

export const maxSimilarPicks = 20;
/** At most this many similar recipes */
export const maxSimilarMatches = 50;
/** At most this many shared foods are named per recipe */
export const maxSharedFoods = 4;

/** Query of `GET /api/v1/cook/similar` */
export const similarQuerySchema = z.object({
  /** Recipe ids, comma separated (see `parseSimilarPicks`) */
  recipes: z.string().min(1).max(maxSimilarPicks * 65),
  scope: z.enum(cookScopes).default("everyone"),
  limit: z.coerce.number().int().min(1).max(maxSimilarMatches).default(maxSimilarMatches),
});
export type SimilarQuery = z.output<typeof similarQuerySchema>;

/** The recipe ids of the `recipes` parameter, each once, in order */
export const parseSimilarPicks = (value: string | null | undefined): string[] => parseIdList(value, maxSimilarPicks);

export interface SimilarMatch {
  recipe: RecipeSummary;
  /** Its foods that a picked recipe uses too, the most telling first; empty when only the kind of dish and the time match */
  shares: string[];
}

/** `GET /api/v1/cook/similar` */
export interface SimilarRecipes {
  /** The picked recipes the viewer can read, in the order asked for */
  picked: RecipeSummary[];
  /** Most similar first, the picked ones left out */
  matches: SimilarMatch[];
}
