import type { CountUnitId } from "../units";
import type { Food } from "./foodData";
import { isMeasureUnit, MEASURE_UNITS, parseSizedUnit, roundTo } from "../units";
import { namesOf } from "./foodData";
import { foodNameKey } from "./normalize";

type Weighable = Pick<Food, "density" | "units"> & Partial<Pick<Food, "names">>;

/**
 * Weights for foods that have none of their own for the unit. Millilitres go through the food's density, or as
 * water without one.
 */
const usualCountUnits: Partial<Record<CountUnitId, { grams: number } | { ml: number }>> = {
  pinch: { grams: 0.4 },
  knifeTip: { grams: 0.4 },
  dash: { ml: 0.6 },
  splash: { ml: 10 },
};

/** "1 Onion", "20 Basilikum" count like pieces */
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

/** Size words scale the unit; splashes and pinches use usual sizes. Null when unknown. */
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

const smallUnits = new Set<string>(["pinch", "dash", "splash", "knifeTip", "tsp", "tbsp", "sprig"]);

/** "A little" amounts, compared by `foodNameKey` with dots as spaces */
const vagueAmounts = new Set(["to taste", "some", "a bit", "bit", "a little", "little", "few", "a few", "as needed", "as required", "optional", "leaf", "leaves", "etwas", "wenig", "ein wenig", "bisschen", "ein bisschen", "nach geschmack", "nach belieben", "n b", "nb", "einige", "ein paar", "paar", "blatt", "blätter"]);

/** Pinch, teaspoon, "to taste": barely weighs */
export function isSmallMeasure(unit: string): boolean {
  const sized = parseSizedUnit(unit);
  if (sized) return smallUnits.has(sized.unit);
  return vagueAmounts.has(foodNameKey(unit.replaceAll(".", " ")));
}

/**
 * A teaspoon or less does not count when recipes are matched against what is at home. Unlike in
 * `isSmallMeasure`, tablespoons and sprigs do count.
 */
const smallMatchingUnits = new Set<string>(["pinch", "dash", "splash", "knifeTip", "tsp"]);

/** Drops are no unit, so matched by word */
const dropWords = new Set(["drop", "drops", "tropfen"]);

/** Leaves are counted, so "2 leaves" is not vague */
const leafWords = new Set(["leaf", "leaves", "blatt", "blätter"]);

export function isSmallForMatching(unit: string): boolean {
  const sized = parseSizedUnit(unit);
  if (sized) return smallMatchingUnits.has(sized.unit);
  const key = foodNameKey(unit.replaceAll(".", " "));
  return dropWords.has(key) || (vagueAmounts.has(key) && !leafWords.has(key));
}
