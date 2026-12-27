import { z } from "zod";

export const nutritionFormulas = ["female", "male", "average"] as const;
export type NutritionFormula = (typeof nutritionFormulas)[number];

export const activityLevels = ["sitting", "light", "active", "very"] as const;
export type ActivityLevel = (typeof activityLevels)[number];

/** Percent of the day's energy: negative to lose weight, positive to gain, 0 to keep it */
export const goalPercentSteps = [-20, -10, 0, 10, 20] as const;
export type GoalPercent = (typeof goalPercentSteps)[number];
export const goalPercentRange = { min: -20, max: 20, step: 10 } as const;

/** The formula is made for adults, so the birth year must give an age in this range */
export const nutritionAgeRange = { min: 18, max: 110 } as const;
export const heightRangeCm = { min: 100, max: 250 } as const;
export const weightRangeKg = { min: 30, max: 300 } as const;
export const ownKcalRange = { min: 800, max: 6000 } as const;

/** Needed without an own number */
export const bodyFields = ["formula", "birthYear", "heightCm", "weightKg", "activity", "goalPercent"] as const;

/** Birth years that give an age within `nutritionAgeRange` in `year` */
export function birthYearRange(year: number): { min: number; max: number } {
  return { min: year - nutritionAgeRange.max, max: year - nutritionAgeRange.min };
}

/** Codes the web translates per field */
export const nutritionProfileErrors = { required: "required", range: "range" } as const;

const range = (schema: z.ZodNumber, { min, max }: { min: number; max: number }) => schema.min(min, nutritionProfileErrors.range).max(max, nutritionProfileErrors.range);

/**
 * With `ownKcal` body fields may be null (weight still sets protein, goal is ignored). Birth year is checked
 * against the current year.
 */
export const nutritionProfileSchema = z
  .strictObject({
    formula: z.enum(nutritionFormulas).nullable().default(null),
    birthYear: z
      .number()
      .int()
      .refine((year) => {
        const { min, max } = birthYearRange(new Date().getFullYear());
        return year >= min && year <= max;
      }, nutritionProfileErrors.range)
      .nullable()
      .default(null),
    heightCm: range(z.number().int(), heightRangeCm).nullable().default(null),
    weightKg: range(z.number(), weightRangeKg).nullable().default(null),
    activity: z.enum(activityLevels).nullable().default(null),
    goalPercent: range(z.number().int(), goalPercentRange).multipleOf(goalPercentRange.step, nutritionProfileErrors.range).nullable().default(null),
    ownKcal: range(z.number().int(), ownKcalRange).nullable().default(null),
  })
  .superRefine(
    (profile, ctx) => {
      if (profile.ownKcal !== null) return;
      for (const field of bodyFields) {
        if (profile[field] === null) ctx.addIssue({ code: "custom", path: [field], message: nutritionProfileErrors.required });
      }
    },
    // Run even if a field failed, to report all missing ones at once
    { when: () => true }
  );

export type NutritionProfileInput = z.output<typeof nutritionProfileSchema>;

/** `GET /api/v1/me/nutrition-profile`; private */
export interface NutritionProfile extends NutritionProfileInput {
  /** ISO */
  updatedAt: string;
}
