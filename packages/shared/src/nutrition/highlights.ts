import type { NutrientKey } from "../foods/foodData";
import { referenceDay } from "./dailyNeeds";

export type HighlightKey = "protein" | "fibre" | "salt" | "saturatedFat" | "fat" | "sugar";

export interface NutritionHighlight {
  key: HighlightKey;
  /** good: worth having more of; warn: worth keeping an eye on */
  kind: "good" | "warn";
}

/** A value above this percentage of the reference day is "high" */
const highPercent = 30;
/** Energy from protein (4 kcal per gram) of at least this share */
const highProteinEnergy = 0.2;
/** Grams of fibre per 100 kcal */
const highFibrePer100Kcal = 3;

/** In the order they are shown, after the good ones */
const warnKeys = ["salt", "saturatedFat", "fat", "sugar"] as const;

export interface HighlightRule extends NutritionHighlight {
  /** In `unit`: a good one is high from here on, one to keep an eye on above it */
  limit: number;
  /** The share of the energy, grams per 100 kcal, or grams in what the values are for */
  unit: "energyPercent" | "gramsPer100Kcal" | "grams";
}

/** The rules of `nutritionHighlights` to show them, in the same order */
export const highlightRules: HighlightRule[] = [
  { key: "protein", kind: "good", limit: highProteinEnergy * 100, unit: "energyPercent" },
  { key: "fibre", kind: "good", limit: highFibrePer100Kcal, unit: "gramsPer100Kcal" },
  ...warnKeys.map((key) => ({ key, kind: "warn", limit: (highPercent * referenceDay[key]) / 100, unit: "grams" }) as const),
];

/**
 * What stands out in one serving: high protein or fibre (good), and salt, saturated fat, fat or sugar above 30% of the
 * EU reference day (warn). Always against the reference, not a person's own day, so the words mean the same for everyone.
 */
export function nutritionHighlights(values: Record<NutrientKey, number>): NutritionHighlight[] {
  const highlights: NutritionHighlight[] = [];
  if (values.kcal > 0) {
    if ((values.protein * 4) / values.kcal >= highProteinEnergy) highlights.push({ key: "protein", kind: "good" });
    if ((values.fibre / values.kcal) * 100 >= highFibrePer100Kcal) highlights.push({ key: "fibre", kind: "good" });
  }
  for (const key of warnKeys) {
    // In whole percentages, so 1.8 g of salt is exactly 30% (6 × 0.3 is a hair under 1.8 in floating point)
    if (100 * values[key] > highPercent * referenceDay[key]) highlights.push({ key, kind: "warn" });
  }
  return highlights;
}
