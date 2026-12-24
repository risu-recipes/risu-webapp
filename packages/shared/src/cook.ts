import type { RecipeSummary } from "./recipe";
import { z } from "zod";
import { maxHaveFoods } from "./foods/pantry";

export const cookScopes = ["mine", "everyone"] as const;
/** `mine`: your own, your household's and your saved recipes; `everyone`: the public recipes as well */
export type CookScope = (typeof cookScopes)[number];

/** Recipes missing more than this are not listed */
export const maxMissing = 2;
/** At most this many recipes per group */
export const maxCookMatches = 100;

/** Query of `GET /api/v1/cook` */
export const cookQuerySchema = z.object({
  /** Food ids, comma separated (see `parseHaveFoods`) */
  foods: z.string().max(maxHaveFoods * 65).default(""),
  scope: z.enum(cookScopes).default("mine"),
  category: z.string().min(1).max(64).optional(),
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
}

/** `GET /api/v1/cook/suggestions`: the foods your recipes use most, staples left out, most used first */
export interface CookSuggestions {
  foodIds: string[];
}
