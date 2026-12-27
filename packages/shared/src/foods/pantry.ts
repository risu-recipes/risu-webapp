import { z } from "zod";
import { idSchema } from "../schemaParts";
import { isSmallForMatching } from "./grams";

/**
 * These foods count as being at home when recipes are matched, and meal plan suggestions do not list them to
 * buy. Stored per household, else per user.
 */
export const defaultStaples = ["salt", "black-pepper", "olive-oil", "butter", "flour", "sugar"] as const;

/** "Often in the pantry" shows the first few that are not staples yet */
export const oftenInPantry = ["garlic", "vinegar", "soy-sauce", "baking-powder", "vegetable-oil", "honey", "mustard", "rice"] as const;

/** Tap water is always there without being a staple */
export const alwaysThere: readonly string[] = ["water"];

export const maxStaples = 200;
export const maxHaveFoods = 50;

export const staplesInputSchema = z.strictObject({ foodIds: z.array(idSchema).max(maxStaples) });

export interface Staples {
  foodIds: string[];
  /** Shared by the user's household */
  household: boolean;
}

/** Families are cached per function, so reuse one per food list */
export type ParentOf = (foodId: string) => string | null | undefined;

/** Cached per `parentOf`, so large fills walk each family once */
const linesByParentOf = new WeakMap<ParentOf, Map<string, readonly string[]>>();

/** Nearest first */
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

/** Same food or one a kind of the other; siblings (red and white onion) are not */
export function sameFamily(a: string, b: string, parentOf: ParentOf): boolean {
  return a === b || lineOf(a, parentOf).includes(b) || lineOf(b, parentOf).includes(a);
}

export const coveredBy = (needed: string, have: Iterable<string>, parentOf: ParentOf): boolean => {
  for (const food of have) {
    if (sameFamily(food, needed, parentOf)) return true;
  }
  return false;
};

/** Same food, a kind of it (smoked salt for salt) or water; "sugar" never covers palm sugar */
export function stapleCovers(needed: string, staples: Iterable<string>, parentOf: ParentOf): boolean {
  if (alwaysThere.includes(needed)) return true;
  for (const staple of staples) {
    if (staple === needed || lineOf(staple, parentOf).includes(needed)) return true;
  }
  return false;
}

/** Has an amount and is more than a teaspoon (see `isSmallForMatching`) */
export function isCountedLine(line: { amount: number; unit: string }): boolean {
  return line.amount > 0 && !isSmallForMatching(line.unit);
}

export type HaveStatus = "have" | "staple" | "missing" | "neutral";

/** A line without a food, or one that does not count, is neutral, the same way the server counts recipes */
export function haveStatusOf(line: { amount: number; unit: string }, foodId: string | undefined, have: readonly string[], staples: readonly string[], parentOf: ParentOf): HaveStatus {
  if (!foodId || !isCountedLine(line)) return "neutral";
  if (coveredBy(foodId, have, parentOf)) return "have";
  if (stapleCovers(foodId, staples, parentOf)) return "staple";
  return "missing";
}

export function parseIdList(value: string | null | undefined, max: number): string[] {
  const ids = (value ?? "").split(",").map((id) => id.trim()).filter((id) => id && id.length <= 64);
  return [...new Set(ids)].slice(0, max);
}

export const parseHaveFoods = (value: string | null | undefined): string[] => parseIdList(value, maxHaveFoods);
