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

/**
 * How a recipe is scaled: by servings when it says what it makes, else by a plain factor (x1, x2) from a base of
 * 1, as there is no number of servings to count from.
 */
export function scalingOf(amountsTo: { amount: number }): { base: number; isFactor: boolean; minValue: number; step: number } {
  const isFactor = !(amountsTo.amount > 0);
  return isFactor ? { base: 1, isFactor, minValue: 0.5, step: 0.5 } : { base: amountsTo.amount, isFactor, minValue: 1, step: 1 };
}

const servingsWords = new Set(["serving", "servings", "portion", "portions", "person", "persons", "people", "portionen", "personen"]);

/** Whether the unit of "makes" only says "servings", which the label of the stepper says already */
export function isServingsUnit(unit: string): boolean {
  return servingsWords.has(unit.trim().toLowerCase());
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
