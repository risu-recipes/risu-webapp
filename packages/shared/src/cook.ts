import type { FoodAisle } from "./foods/foodData";
import type { ParentOf } from "./foods/pantry";
import type { RecipeSummary } from "./recipe";
import { z } from "zod";
import { lineOf, maxHaveFoods, parseIdList } from "./foods/pantry";

export const cookScopes = ["mine", "everyone"] as const;
/** `everyone` adds the public recipes to `mine` */
export type CookScope = (typeof cookScopes)[number];

/** Recipes missing more are no match, only listed when matches are few (`CookResults.closest`) */
export const maxMissing = 2;
/** Per group */
export const maxCookMatches = 100;
/** Below this, the closest other recipes are listed too */
export const fewMatches = 5;
/** At most this many matches and closest recipes together when there are few matches */
export const maxWithClosest = 10;

export const cookQuerySchema = z.object({
  /** Food ids, comma separated (see `parseHaveFoods`) */
  foods: z.string().max(maxHaveFoods * 65).default(""),
  scope: z.enum(cookScopes).default("mine"),
});
export type CookQuery = z.output<typeof cookQuerySchema>;

export interface CookMatch {
  recipe: RecipeSummary;
  uses: string[];
  /** Foods of the recipe that neither the user's foods nor the staples cover */
  missing: string[];
}

export interface CookResults {
  ready: CookMatch[];
  almost: CookMatch[];
  twoMissing: CookMatch[];
  /**
   * Filled only when there are fewer than `fewMatches` matches: recipes that use one of the foods and miss the
   * fewest, up to `maxWithClosest` in all
   */
  closest: CookMatch[];
}

export const foodGroups = ["vegetables", "protein", "dairy", "cupboard"] as const;
/** `protein` is "Eggs, meat and fish" */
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

/** Foods (with kinds) shelved by the milk that nobody would look for under "Dairy" */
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

export const suggestedPerGroup = 8;

/** `GET /api/v1/cook/suggestions`: most used first, no staples, `suggestedPerGroup` per group */
export interface CookSuggestions {
  foodIds: string[];
}

export const maxSimilarPicks = 20;
export const maxSimilarMatches = 50;
/** Per recipe */
export const maxSharedFoods = 4;

export const similarQuerySchema = z.object({
  /** Recipe ids, comma separated (see `parseSimilarPicks`) */
  recipes: z.string().min(1).max(maxSimilarPicks * 65),
  scope: z.enum(cookScopes).default("everyone"),
  limit: z.coerce.number().int().min(1).max(maxSimilarMatches).default(maxSimilarMatches),
});
export type SimilarQuery = z.output<typeof similarQuerySchema>;

/** Each id once, in order */
export const parseSimilarPicks = (value: string | null | undefined): string[] => parseIdList(value, maxSimilarPicks);

export interface SimilarMatch {
  recipe: RecipeSummary;
  /** Most telling first; empty when only dish kind and time match */
  shares: string[];
}

export interface SimilarRecipes {
  /** Only those the viewer can read, in request order */
  picked: RecipeSummary[];
  /** Most similar first, without the picked ones */
  matches: SimilarMatch[];
}
