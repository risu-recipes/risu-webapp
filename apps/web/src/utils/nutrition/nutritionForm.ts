import type { ActivityLevel, NutritionFormula, NutritionGoal, NutritionProfile, NutritionProfileInput } from "@risu/shared/nutrition/profile";
import { nutritionProfileSchema } from "@risu/shared/nutrition/profile";
import { cmOf, feetAndInches, kgOf, poundsOf } from "./bodyUnits";

/** What the daily needs form holds; numbers are NaN while a field is empty. Height and weight are kept in both unit systems */
export interface NutritionDraft {
  formula: NutritionFormula | null;
  birthYear: number;
  heightCm: number;
  heightFt: number;
  heightIn: number;
  weightKg: number;
  weightLb: number;
  activity: ActivityLevel | null;
  goal: NutritionGoal | null;
  useOwn: boolean;
  ownKcal: number;
}

export const draftFields = ["formula", "birthYear", "height", "weight", "activity", "goal", "ownKcal"] as const;
export type DraftField = (typeof draftFields)[number];
export type DraftError = "required" | "range";
export type DraftErrors = Partial<Record<DraftField, DraftError>>;

export type DraftCheck = { input: NutritionProfileInput; errors?: undefined } | { input?: undefined; errors: DraftErrors };

const numberOr = (value: number | null) => value ?? Number.NaN;
const orNull = (value: number) => (Number.isNaN(value) ? null : value);

/** The form filled from a saved profile, or empty with "keep weight" as the goal */
export function draftOf(profile: NutritionProfile | null): NutritionDraft {
  const height = profile?.heightCm == null ? null : feetAndInches(profile.heightCm);
  return {
    formula: profile?.formula ?? null,
    birthYear: numberOr(profile?.birthYear ?? null),
    heightCm: numberOr(profile?.heightCm ?? null),
    heightFt: numberOr(height?.feet ?? null),
    heightIn: numberOr(height?.inches ?? null),
    weightKg: numberOr(profile?.weightKg ?? null),
    weightLb: numberOr(profile?.weightKg == null ? null : poundsOf(profile.weightKg)),
    activity: profile?.activity ?? null,
    goal: profile ? profile.goal : "keep",
    useOwn: profile?.ownKcal != null,
    ownKcal: numberOr(profile?.ownKcal ?? null),
  };
}

function heightOf(draft: NutritionDraft, imperial: boolean): number | null {
  if (!imperial) return orNull(Math.round(draft.heightCm));
  if (Number.isNaN(draft.heightFt) && Number.isNaN(draft.heightIn)) return null;
  return cmOf(orNull(draft.heightFt) ?? 0, orNull(draft.heightIn) ?? 0);
}

function weightOf(draft: NutritionDraft, imperial: boolean): number | null {
  if (imperial) return Number.isNaN(draft.weightLb) ? null : kgOf(draft.weightLb);
  return Number.isNaN(draft.weightKg) ? null : Math.round(draft.weightKg * 10) / 10;
}

const fieldOfPath: Record<string, DraftField> = { formula: "formula", birthYear: "birthYear", heightCm: "height", weightKg: "weight", activity: "activity", goal: "goal", ownKcal: "ownKcal" };

/**
 * The profile to save, in metric (feet, inches and pounds converted), or what is wrong per field, checked with the
 * shared schema the API uses. With "use my own number" the number is needed, and the body fields given still count.
 */
export function checkDraft(draft: NutritionDraft, imperial: boolean): DraftCheck {
  const ownKcal = draft.useOwn ? orNull(draft.ownKcal) : null;
  if (draft.useOwn && ownKcal === null) return { errors: { ownKcal: "required" } };
  const result = nutritionProfileSchema.safeParse({
    formula: draft.formula,
    birthYear: orNull(draft.birthYear),
    heightCm: heightOf(draft, imperial),
    weightKg: weightOf(draft, imperial),
    activity: draft.activity,
    goal: draft.goal,
    ownKcal,
  });
  if (result.success) return { input: result.data };
  const errors: DraftErrors = {};
  for (const issue of result.error.issues) {
    const field = fieldOfPath[String(issue.path[0])];
    if (field) errors[field] ??= issue.message === "required" ? "required" : "range";
  }
  return { errors };
}
