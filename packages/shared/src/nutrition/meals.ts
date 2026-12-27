import type { Category } from "../category";
import type { DailyNeeds } from "./dailyNeeds";

/** Percent of the day for a recipe in no category with a share, which counts as a main meal */
export const mainMealShare = 35;

export interface MealShare {
  /** Ties joined ("Dinner / Lunch"); null without a share */
  name: string | null;
  /** Percent of the day */
  share: number;
}

/** Ties are all named, sorted, so category order does not matter */
export function mealShareOf(categories: Pick<Category, "name" | "mealShare">[]): MealShare {
  const shares = categories.flatMap(({ mealShare }) => (mealShare === null ? [] : [mealShare]));
  if (shares.length === 0) return { name: null, share: mainMealShare };
  const share = Math.max(...shares);
  const names = [...new Set(categories.filter((category) => category.mealShare === share).map((category) => category.name))];
  return { name: names.sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" })).join(" / "), share };
}

/** To the nearest half, at least 0.5 */
export function servingsFor(kcalPerServing: number, needs: Pick<DailyNeeds, "kcal">, share: number): number {
  if (!(kcalPerServing > 0)) return 0.5;
  return Math.max(0.5, Math.round(((needs.kcal * share) / 100 / kcalPerServing) * 2) / 2);
}
