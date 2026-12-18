import type { UnitSystem } from "@risu/shared/units";
import type { Ingredient } from "../../models/recipe";
import { i18n } from "../../i18n/i18n";
import { formatQuantity } from "../units/formatQuantity";

type Amount = Pick<Ingredient, "scales" | "unit"> & { amount: number | null };

/** Ingredients scale with the servings unless they explicitly opt out. */
export function ingredientScales(ingredient: Pick<Ingredient, "scales">): boolean {
  return ingredient.scales ?? true;
}

export function getScaledAmount(
  amount: number,
  scales: boolean | undefined,
  amountMultiplier: number
): number {
  return ingredientScales({ scales }) ? amount * amountMultiplier : amount;
}

/** A multiplier is usable when it is a finite number above zero. */
export function isValidMultiplier(multiplier: number): boolean {
  return Number.isFinite(multiplier) && multiplier > 0;
}

/** Multiplier that turns the base servings into the wanted ones; undefined for unusable input. */
export function servingsToMultiplier(
  servings: number,
  baseServings: number
): number | undefined {
  if (!(baseServings > 0)) return undefined;
  const multiplier = servings / baseServings;
  return isValidMultiplier(multiplier) ? multiplier : undefined;
}

export function multiplierToServings(
  multiplier: number,
  baseServings: number
): number {
  return multiplier * baseServings;
}

/** Servings offered in menus: 1x to 4x the base plus the current amount, sorted without duplicates. */
export function getServingOptions(
  baseServings: number,
  currentServings: number
): number[] {
  return [
    ...new Set([1, 2, 3, 4].map((n) => n * baseServings).concat(currentServings)),
  ].sort((a, b) => a - b);
}

/** Display text of an ingredient amount, e.g. "200 g", "2" or "to taste"; converted when `system` asks for it. */
export function formatIngredientAmount(
  ingredient: Amount,
  amountMultiplier: number,
  system: UnitSystem = "original"
): string {
  if (!ingredient.amount) return i18n.t("toTaste");
  const amount = getScaledAmount(
    ingredient.amount,
    ingredient.scales,
    amountMultiplier
  );
  const adjusted = ingredientScales(ingredient) && amountMultiplier !== 1;
  return formatQuantity(amount, ingredient.unit, system, adjusted);
}
