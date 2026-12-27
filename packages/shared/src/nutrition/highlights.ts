import type { NutrientKey } from "../foods/foodData";
import { referenceDay } from "./dailyNeeds";

export type HighlightKey = "protein" | "fibre" | "salt" | "saturatedFat" | "fat" | "sugar";

export interface NutritionHighlight {
  key: HighlightKey;
  /** good: worth having more of; warn: worth keeping an eye on */
  kind: "good" | "warn";
}

/** Percent of the reference day */
const highPercent = 30;
/** High protein starts at this share of the energy (4 kcal per gram) */
const highProteinEnergy = 0.2;
/** g per 100 kcal */
const highFibrePer100Kcal = 3;

/** Display order, after good ones */
const warnKeys = ["salt", "saturatedFat", "fat", "sugar"] as const;

export interface HighlightRule extends NutritionHighlight {
  /** In `unit`; a good value is high from this limit on, a warning only above it */
  limit: number;
  unit: "energyPercent" | "gramsPer100Kcal" | "grams";
}

/** Same order as `nutritionHighlights` */
export const highlightRules: HighlightRule[] = [
  { key: "protein", kind: "good", limit: highProteinEnergy * 100, unit: "energyPercent" },
  { key: "fibre", kind: "good", limit: highFibrePer100Kcal, unit: "gramsPer100Kcal" },
  ...warnKeys.map((key) => ({ key, kind: "warn", limit: (highPercent * referenceDay[key]) / 100, unit: "grams" }) as const),
];

/** Per serving, against the EU reference day, not a personal one, so words mean the same for all */
export function nutritionHighlights(values: Record<NutrientKey, number>): NutritionHighlight[] {
  const highlights: NutritionHighlight[] = [];
  if (values.kcal > 0) {
    if ((values.protein * 4) / values.kcal >= highProteinEnergy) highlights.push({ key: "protein", kind: "good" });
    if ((values.fibre / values.kcal) * 100 >= highFibrePer100Kcal) highlights.push({ key: "fibre", kind: "good" });
  }
  for (const key of warnKeys) {
    // Whole percentages: 6 × 0.3 is a hair under 1.8 in floating point
    if (100 * values[key] > highPercent * referenceDay[key]) highlights.push({ key, kind: "warn" });
  }
  return highlights;
}
