import type { NutrientKey } from "../foods/foodData";
import type { ActivityLevel, NutritionFormula, NutritionProfileInput } from "./profile";

/** The nutrients a day has a target for: everything but the energy */
export type TargetKey = Exclude<NutrientKey, "kcal">;
export type NutrientTargets = Record<TargetKey, number>;

/** The EU reference intake of an adult (Regulation 1169/2011, Annex XIII), the "2,000 kcal day" on food labels */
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

/** Mifflin-St Jeor: the constant after weight, height and age; "average" sits in the middle of the two */
export const formulaConstants: Record<NutritionFormula, number> = { male: 5, female: -161, average: -78 };
export const activityFactors: Record<ActivityLevel, number> = { sitting: 1.2, light: 1.375, active: 1.55, very: 1.725 };
/** The goal's percentage as a factor: -10 is 0.9, 20 is 1.2 */
export const goalFactorOf = (goalPercent: number) => 1 + goalPercent / 100;

/** Grams of protein per kg of body weight a day */
const proteinPerKg = 0.8;

export interface DailyNeeds {
  /** Rounded to tens; null when the person gave their own number (and so are the factors) */
  restingKcal: number | null;
  activityFactor: number | null;
  goalFactor: number | null;
  /** The energy of the day, rounded to tens (the person's own number as given) */
  kcal: number;
  /** Grams a day */
  targets: NutrientTargets;
}

const roundToTen = (value: number) => Math.round(value / 10) * 10;

/** Targets of a day of `kcal`: protein by the body weight (or the reference scaled), the rest from the EU reference */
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

/**
 * The energy and nutrients of a person's day in `year` (the age is `year` minus the birth year). Expects a profile
 * that passed `nutritionProfileSchema`: either an own number or every body field.
 */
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

/** The reference day in the shape of `dailyNeeds`, for comparing without a profile */
export const referenceNeeds: DailyNeeds = {
  restingKcal: null,
  activityFactor: null,
  goalFactor: null,
  kcal: referenceDay.kcal,
  targets: targetsOf(referenceDay.kcal, null),
};
