import type { Category } from "../category";
import type { DailyNeeds } from "./dailyNeeds";

/** Whole percent of the day a recipe in no category with a share counts as: a main meal */
export const mainMealShare = 35;

/** The share of the day a recipe is eaten as, and the category that gave it */
export interface MealShare {
  /** The category's name as written (names of categories with the same largest share, joined: "Dinner / Lunch"); null when no category has a share (a main meal) */
  name: string | null;
  /** Whole percent of the day */
  share: number;
}

/**
 * The largest share among the recipe's categories that have one, else a main meal. Categories with the same largest
 * share are all named, by name, so the order the recipe lists them in does not pick one ("Dinner / Lunch").
 */
export function mealShareOf(categories: Pick<Category, "name" | "mealShare">[]): MealShare {
  const shares = categories.flatMap(({ mealShare }) => (mealShare === null ? [] : [mealShare]));
  if (shares.length === 0) return { name: null, share: mainMealShare };
  const share = Math.max(...shares);
  const names = [...new Set(categories.filter((category) => category.mealShare === share).map((category) => category.name))];
  return { name: names.sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" })).join(" / "), share };
}

/** How many servings fill `share` (whole percent) of the day, to the nearest half and at least half a serving */
export function servingsFor(kcalPerServing: number, needs: Pick<DailyNeeds, "kcal">, share: number): number {
  if (!(kcalPerServing > 0)) return 0.5;
  return Math.max(0.5, Math.round(((needs.kcal * share) / 100 / kcalPerServing) * 2) / 2);
}
