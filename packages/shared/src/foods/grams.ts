import type { CountUnitId } from "../units";
import type { Food } from "./foodData";
import { isMeasureUnit, MEASURE_UNITS, parseSizedUnit, roundTo } from "../units";
import { namesOf } from "./foodData";
import { foodNameKey } from "./normalize";

type Weighable = Pick<Food, "density" | "units"> & Partial<Pick<Food, "names">>;

/**
 * What a small count unit weighs when the food does not say: a pinch or knife tip of anything in grams, a dash or
 * splash in millilitres (through the food's density, as water without one).
 */
const usualCountUnits: Partial<Record<CountUnitId, { grams: number } | { ml: number }>> = {
  pinch: { grams: 0.4 },
  knifeTip: { grams: 0.4 },
  dash: { ml: 0.6 },
  splash: { ml: 10 },
};

/** A unit that is the food's own name ("1 Onion", "20 Basilikum") counts the food like pieces */
function isOwnName(unit: string, food: Weighable): boolean {
  if (!food.names) return false;
  const key = foodNameKey(unit);
  return Object.values(food.names).some((names) => namesOf(names).some((name) => foodNameKey(name) === key));
}

function gramsPerCountUnit(id: CountUnitId, food: Weighable): number | undefined {
  const own = food.units[id];
  if (own !== undefined) return own;
  const usual = usualCountUnits[id];
  if (!usual) return undefined;
  return "grams" in usual ? usual.grams : usual.ml * (food.density ?? 1);
}

const onePiece = { unit: "piece", factor: 1 } as const;

/**
 * How many grams an amount of a food is: a weight directly, a volume through the food's density, a count unit
 * ("2 cloves", or "2" without a unit for pieces) through its weight per unit, a pinch or splash by its usual size.
 * Size words scale the unit ("1 heaped tbsp"). Null when it cannot be known.
 */
export function gramsOf(amount: number, unit: string, food: Weighable): number | null {
  if (!(amount > 0)) return null;
  const sized = unit.trim() ? (parseSizedUnit(unit) ?? (isOwnName(unit, food) ? onePiece : undefined)) : onePiece;
  if (!sized) return null;
  const { unit: id, factor } = sized;
  if (isMeasureUnit(id)) {
    const measure = MEASURE_UNITS[id];
    if (measure.dimension === "mass") return roundTo(amount * factor * measure.factor, 1);
    return food.density === null ? null : roundTo(amount * factor * measure.factor * food.density, 1);
  }
  const perUnit = gramsPerCountUnit(id, food);
  return perUnit === undefined ? null : roundTo(amount * factor * perUnit, 1);
}

/** Units of a little seasoning or garnish */
const smallUnits = new Set<string>(["pinch", "dash", "splash", "knifeTip", "tsp", "tbsp", "sprig"]);

/** Amounts that say "a little" rather than how much, in English and German (compared by `foodNameKey`, dots as spaces) */
const vagueAmounts = new Set(["to taste", "some", "a bit", "bit", "a little", "little", "few", "a few", "as needed", "as required", "optional", "leaf", "leaves", "etwas", "wenig", "ein wenig", "bisschen", "ein bisschen", "nach geschmack", "nach belieben", "n b", "nb", "einige", "ein paar", "paar", "blatt", "blätter"]);

/** Whether an ingredient's unit is a small measure (a pinch, a teaspoon, "to taste"), whose amount barely weighs */
export function isSmallMeasure(unit: string): boolean {
  const sized = parseSizedUnit(unit);
  if (sized) return smallUnits.has(sized.unit);
  return vagueAmounts.has(foodNameKey(unit.replaceAll(".", " ")));
}

/**
 * Units that do not count when recipes are matched against what is at home: a teaspoon or less. Tablespoons and sprigs
 * count (cream, fresh herbs), unlike for nutrition (see `isSmallMeasure`).
 */
const smallMatchingUnits = new Set<string>(["pinch", "dash", "splash", "knifeTip", "tsp"]);

/** Drops are no unit of their own, so they are told by the word */
const dropWords = new Set(["drop", "drops", "tropfen"]);

/** Leaves are counted (basil, sage), so "2 leaves" is not vague for matching */
const leafWords = new Set(["leaf", "leaves", "blatt", "blätter"]);

/** Whether an ingredient's unit is too small to count when matching (a teaspoon, a pinch, a dash, drops, "to taste") */
export function isSmallForMatching(unit: string): boolean {
  const sized = parseSizedUnit(unit);
  if (sized) return smallMatchingUnits.has(sized.unit);
  const key = foodNameKey(unit.replaceAll(".", " "));
  return dropWords.has(key) || (vagueAmounts.has(key) && !leafWords.has(key));
}
