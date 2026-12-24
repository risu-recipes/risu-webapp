import type { ActivityLevel, NutritionFormula, NutritionProfile, NutritionProfileInput } from "@risu/shared/nutrition/profile";
import { nutritionProfileSchema } from "@risu/shared/nutrition/profile";
import { cmOf, feetAndInches, kgOf, poundsOf } from "@/utils/nutrition/bodyUnits";

/** How the day is worked out: from the body details and the goal, or the person's own number */
export const nutritionModes = ["details", "own"] as const;
export type NutritionMode = (typeof nutritionModes)[number];

/**
 * What the daily needs form holds; numbers are NaN while a field is empty. Height and weight are kept in both unit
 * systems. The fields of the way not chosen stay as typed, so switching back brings them back.
 */
export interface NutritionDraft {
  mode: NutritionMode;
  formula: NutritionFormula | null;
  birthYear: number;
  heightCm: number;
  heightFt: number;
  heightIn: number;
  weightKg: number;
  weightLb: number;
  activity: ActivityLevel | null;
  /** -20 to 20 in steps of 10 */
  goalPercent: number;
  ownKcal: number;
}

export const draftFields = ["formula", "birthYear", "height", "weight", "activity", "ownKcal"] as const;
export type DraftField = (typeof draftFields)[number];
export type DraftError = "required" | "range";
export type DraftErrors = Partial<Record<DraftField, DraftError>>;

export type DraftCheck = { input: NutritionProfileInput; errors?: undefined } | { input?: undefined; errors: DraftErrors };

const numberOr = (value: number | null) => value ?? Number.NaN;
const orNull = (value: number) => (Number.isNaN(value) ? null : value);

/** The form filled from a saved profile, or empty with keeping the weight as the goal */
export function draftOf(profile: NutritionProfile | null): NutritionDraft {
  const height = profile?.heightCm == null ? null : feetAndInches(profile.heightCm);
  return {
    mode: profile?.ownKcal != null ? "own" : "details",
    formula: profile?.formula ?? null,
    birthYear: numberOr(profile?.birthYear ?? null),
    heightCm: numberOr(profile?.heightCm ?? null),
    heightFt: numberOr(height?.feet ?? null),
    heightIn: numberOr(height?.inches ?? null),
    weightKg: numberOr(profile?.weightKg ?? null),
    weightLb: numberOr(profile?.weightKg == null ? null : poundsOf(profile.weightKg)),
    activity: profile?.activity ?? null,
    goalPercent: profile?.goalPercent ?? 0,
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

const fieldOfPath: Record<string, DraftField> = { formula: "formula", birthYear: "birthYear", heightCm: "height", weightKg: "weight", activity: "activity", ownKcal: "ownKcal" };

/**
 * The profile to save, in metric (feet, inches and pounds converted), or what is wrong per field, checked with the
 * shared schema the API uses. Only the chosen way counts: the own number alone, or the details without it.
 */
export function checkDraft(draft: NutritionDraft, imperial: boolean): DraftCheck {
  const ownKcal = orNull(draft.ownKcal);
  if (draft.mode === "own" && ownKcal === null) return { errors: { ownKcal: "required" } };
  const result = nutritionProfileSchema.safeParse(
    draft.mode === "own"
      ? { ownKcal }
      : {
          formula: draft.formula,
          birthYear: orNull(draft.birthYear),
          heightCm: heightOf(draft, imperial),
          weightKg: weightOf(draft, imperial),
          activity: draft.activity,
          goalPercent: draft.goalPercent,
          ownKcal: null,
        }
  );
  if (result.success) return { input: result.data };
  const errors: DraftErrors = {};
  for (const issue of result.error.issues) {
    const field = fieldOfPath[String(issue.path[0])];
    if (field) errors[field] ??= issue.message === "required" ? "required" : "range";
  }
  return { errors };
}
