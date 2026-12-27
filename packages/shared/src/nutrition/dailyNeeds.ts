import type { NutrientKey } from "../foods/foodData";
import type { ActivityLevel, NutritionFormula, NutritionProfileInput } from "./profile";

export type TargetKey = Exclude<NutrientKey, "kcal">;
export type NutrientTargets = Record<TargetKey, number>;

/** EU adult reference intake (Regulation 1169/2011, Annex XIII) */
export const referenceDay: Record<NutrientKey, number> = {
  kcal: 2000,
  protein: 50,
  carbs: 260,
  sugar: 90,
  fat: 70,
  saturatedFat: 20,
  fibre: 30,
  salt: 6,
};

/** Mifflin-St Jeor constant; "average" is the midpoint */
export const formulaConstants: Record<NutritionFormula, number> = { male: 5, female: -161, average: -78 };
export const activityFactors: Record<ActivityLevel, number> = { sitting: 1.2, light: 1.375, active: 1.55, very: 1.725 };
/** -10 is 0.9, 20 is 1.2 */
export const goalFactorOf = (goalPercent: number) => 1 + goalPercent / 100;

/** g per kg body weight per day */
const proteinPerKg = 0.8;

export interface DailyNeeds {
  /** To tens; null with an own number (factors too) */
  restingKcal: number | null;
  activityFactor: number | null;
  goalFactor: number | null;
  /** Rounded to tens (own number as given) */
  kcal: number;
  /** g per day */
  targets: NutrientTargets;
}

const roundToTen = (value: number) => Math.round(value / 10) * 10;

/** Protein by body weight (else scaled reference), rest from EU reference */
function targetsOf(kcal: number, weightKg: number | null): NutrientTargets {
  const scale = kcal / referenceDay.kcal;
  return {
    protein: Math.round(weightKg === null ? referenceDay.protein * scale : weightKg * proteinPerKg),
    carbs: Math.round(referenceDay.carbs * scale),
    sugar: Math.round(referenceDay.sugar * scale),
    fat: Math.round(referenceDay.fat * scale),
    saturatedFat: Math.round(referenceDay.saturatedFat * scale),
    fibre: referenceDay.fibre,
    salt: referenceDay.salt,
  };
}

/** `year` sets the age. Expects a profile that passed `nutritionProfileSchema`. */
export function dailyNeeds(profile: NutritionProfileInput, year: number): DailyNeeds {
  if (profile.ownKcal !== null) {
    return { restingKcal: null, activityFactor: null, goalFactor: null, kcal: profile.ownKcal, targets: targetsOf(profile.ownKcal, profile.weightKg) };
  }
  const { formula, birthYear, heightCm, weightKg, activity, goalPercent } = profile;
  if (formula === null || birthYear === null || heightCm === null || weightKg === null || activity === null || goalPercent === null) {
    throw new Error("A profile without its own number needs every body field");
  }
  const resting = 10 * weightKg + 6.25 * heightCm - 5 * (year - birthYear) + formulaConstants[formula];
  const activityFactor = activityFactors[activity];
  const goalFactor = goalFactorOf(goalPercent);
  const kcal = roundToTen(resting * activityFactor * goalFactor);
  return { restingKcal: roundToTen(resting), activityFactor, goalFactor, kcal, targets: targetsOf(kcal, weightKg) };
}

/** Same shape as `dailyNeeds` */
export const referenceNeeds: DailyNeeds = {
  restingKcal: null,
  activityFactor: null,
  goalFactor: null,
  kcal: referenceDay.kcal,
  targets: targetsOf(referenceDay.kcal, null),
};
