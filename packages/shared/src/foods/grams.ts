import type { Food } from "./foodData";
import { isMeasureUnit, MEASURE_UNITS, parseUnit, roundTo } from "../units";

/**
 * How many grams an amount of a food is: a weight directly, a volume through the food's density, a count unit
 * ("2 cloves", or "2" without a unit for pieces) through its weight per unit. Null when it cannot be known.
 */
export function gramsOf(amount: number, unit: string, food: Pick<Food, "density" | "units">): number | null {
  if (!(amount > 0)) return null;
  const id = unit.trim() ? parseUnit(unit) : "piece";
  if (!id) return null;
  if (isMeasureUnit(id)) {
    const measure = MEASURE_UNITS[id];
    if (measure.dimension === "mass") return roundTo(amount * measure.factor, 1);
    return food.density === null ? null : roundTo(amount * measure.factor * food.density, 1);
  }
  const perUnit = food.units[id];
  return perUnit === undefined ? null : roundTo(amount * perUnit, 1);
}
