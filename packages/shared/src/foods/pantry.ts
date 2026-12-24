import { z } from "zod";
import { idSchema } from "../schemaParts";
import { isSmallForMatching } from "./grams";

/**
 * The "Pantry basics", what a household always has (salt, oil, flour): these count as there when recipes are matched against what is at
 * home, and the meal plan's suggestions leave them out of what is bought. Stored per household, else per user.
 */
export const defaultStaples = ["salt", "black-pepper", "olive-oil", "butter", "flour", "sugar"] as const;

/** Offered under "Often in the pantry" in the "Pantry basics" sheet, the first few that are not staples yet */
export const oftenInPantry = ["garlic", "vinegar", "soy-sauce", "baking-powder", "vegetable-oil", "honey", "mustard", "rice"] as const;

/** Nobody lists tap water, so it is always there without being a staple */
export const alwaysThere: readonly string[] = ["water"];

export const maxStaples = 200;
export const maxHaveFoods = 50;

/** Body of `PUT /api/v1/staples` */
export const staplesInputSchema = z.strictObject({ foodIds: z.array(idSchema).max(maxStaples) });

/** `GET /api/v1/staples` */
export interface Staples {
  foodIds: string[];
  /** The list belongs to the user's household (everyone in it shares it) */
  household: boolean;
}

/**
 * The broader food of a food ("onion" for red onion), null for none or an unknown food. Pass one function per food
 * list and keep it (the server's catalog has one): the families it gives are remembered per function.
 */
export type ParentOf = (foodId: string) => string | null | undefined;

/** The lines worked out so far, per `parentOf` (so a fill over thousands of recipes walks each family once) */
const linesByParentOf = new WeakMap<ParentOf, Map<string, readonly string[]>>();

/** The food and its broader foods, nearest first */
export function lineOf(foodId: string, parentOf: ParentOf): readonly string[] {
  let lines = linesByParentOf.get(parentOf);
  if (!lines) {
    lines = new Map();
    linesByParentOf.set(parentOf, lines);
  }
  const known = lines.get(foodId);
  if (known) return known;
  const line = [foodId];
  let current: string | null | undefined = parentOf(foodId);
  while (current && !line.includes(current) && line.length < 8) {
    line.push(current);
    current = parentOf(current);
  }
  lines.set(foodId, line);
  return line;
}

/**
 * Whether a food you have stands for a food a recipe needs: the same food, or one is a kind of the other (you have
 * onions and the recipe wants red onion, or the other way round). Two kinds of one food (red and white onion) are not.
 */
export function sameFamily(a: string, b: string, parentOf: ParentOf): boolean {
  return a === b || lineOf(a, parentOf).includes(b) || lineOf(b, parentOf).includes(a);
}

/** Whether any of `have` stands for `needed` (see `sameFamily`) */
export const coveredBy = (needed: string, have: Iterable<string>, parentOf: ParentOf): boolean => {
  for (const food of have) {
    if (sameFamily(food, needed, parentOf)) return true;
  }
  return false;
};

/**
 * Whether the staples stand for a needed food: the same food, a staple that is a kind of it (smoked salt for salt), or
 * water. Never the other way round: "sugar" at home does not make palm sugar or muscovado there.
 */
export function stapleCovers(needed: string, staples: Iterable<string>, parentOf: ParentOf): boolean {
  if (alwaysThere.includes(needed)) return true;
  for (const staple of staples) {
    if (staple === needed || lineOf(staple, parentOf).includes(needed)) return true;
  }
  return false;
}

/**
 * Whether an ingredient line counts when a recipe is matched against what is at home: it has an amount and is not a
 * teaspoon or less (a pinch, a dash, drops, "to taste", see `isSmallForMatching`), whose food nobody buys for one recipe
 */
export function isCountedLine(line: { amount: number; unit: string }): boolean {
  return line.amount > 0 && !isSmallForMatching(line.unit);
}

/** How an ingredient stands against what is at home: you have it, it is a staple, it is missing, or it does not count */
export type HaveStatus = "have" | "staple" | "missing" | "neutral";

/**
 * The status of an ingredient for the foods you have and the staples. A line without a food or one that does not count
 * (see `isCountedLine`) is neutral whatever you have, as the server counts recipes; else you have it, it is always at
 * home (see `stapleCovers`), or it is missing
 */
export function haveStatusOf(line: { amount: number; unit: string }, foodId: string | undefined, have: readonly string[], staples: readonly string[], parentOf: ParentOf): HaveStatus {
  if (!foodId || !isCountedLine(line)) return "neutral";
  if (coveredBy(foodId, have, parentOf)) return "have";
  if (stapleCovers(foodId, staples, parentOf)) return "staple";
  return "missing";
}

/** Comma separated ids, each once, in order, at most `max` */
export function parseIdList(value: string | null | undefined, max: number): string[] {
  const ids = (value ?? "").split(",").map((id) => id.trim()).filter((id) => id && id.length <= 64);
  return [...new Set(ids)].slice(0, max);
}

/** The foods of the `have` URL parameter (comma separated ids), each once, in order */
export const parseHaveFoods = (value: string | null | undefined): string[] => parseIdList(value, maxHaveFoods);
