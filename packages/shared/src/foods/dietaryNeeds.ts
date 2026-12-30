import type { Diet, FoodContent } from "./contents";
import { z } from "zod";
import { contentsLeftOutBy, diets, foodContents, sortContents } from "./contents";

/** Null is no special diet */
export const dietSchema = z.enum(diets).nullable();
/** Allergies, and what somebody never eats */
export const avoidedContentsSchema = z.array(z.enum(foodContents)).max(foodContents.length).transform(sortContents);

/** PUT replaces them. The defaults mean the person eats everything */
export const dietaryNeedsSchema = z.strictObject({ diet: dietSchema.default(null), avoids: avoidedContentsSchema.default([]) });

export interface DietaryNeeds {
  diet: Diet | null;
  avoids: FoodContent[];
}

export const noDietaryNeeds: DietaryNeeds = { diet: null, avoids: [] };

/** What a recipe must not contain to suit all of them */
export function contentsLeftOut(needs: readonly DietaryNeeds[]): FoodContent[] {
  return sortContents(needs.flatMap(({ diet, avoids }) => [...(diet ? contentsLeftOutBy(diet) : []), ...avoids]));
}

/** The part of the contents that does not suit */
export function unsuitableContents(contents: readonly FoodContent[], needs: DietaryNeeds): FoodContent[] {
  const leftOut = contentsLeftOut([needs]);
  return sortContents(contents.filter((content) => leftOut.includes(content)));
}
