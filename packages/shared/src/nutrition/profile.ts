import { z } from "zod";

/** Which Mifflin-St Jeor formula: the female one, the male one, or the middle of the two */
export const nutritionFormulas = ["female", "male", "average"] as const;
export type NutritionFormula = (typeof nutritionFormulas)[number];

export const activityLevels = ["sitting", "light", "active", "very"] as const;
export type ActivityLevel = (typeof activityLevels)[number];

/** The goal as a share of the day: negative to lose, positive to gain, 0 to keep the weight */
export const goalPercentSteps = [-20, -10, 0, 10, 20] as const;
export type GoalPercent = (typeof goalPercentSteps)[number];
export const goalPercentRange = { min: -20, max: 20, step: 10 } as const;

/** The formula is made for adults, so a birth year must give an age in this range in the current year */
export const nutritionAgeRange = { min: 18, max: 110 } as const;
export const heightRangeCm = { min: 100, max: 250 } as const;
export const weightRangeKg = { min: 30, max: 300 } as const;
export const ownKcalRange = { min: 800, max: 6000 } as const;

/** The fields the calculation needs unless the person gives their own number */
export const bodyFields = ["formula", "birthYear", "heightCm", "weightKg", "activity", "goalPercent"] as const;
export type BodyField = (typeof bodyFields)[number];

/** Birth years that give an adult age in `year`: the oldest first */
export function birthYearRange(year: number): { min: number; max: number } {
  return { min: year - nutritionAgeRange.max, max: year - nutritionAgeRange.min };
}

/** Error messages are codes the web app translates per field */
export const nutritionProfileErrors = { required: "required", range: "range" } as const;

const range = (schema: z.ZodNumber, { min, max }: { min: number; max: number }) => schema.min(min, nutritionProfileErrors.range).max(max, nutritionProfileErrors.range);

/**
 * Body of `PUT /api/v1/me/nutrition-profile`, replacing what was there. With `ownKcal` the body fields may be null (the
 * ones given still count: the weight sets the protein, but the own number has no goal); without it they are all
 * needed. The birth year is checked against the current year.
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
    // Also when a field failed, so a form gets every missing field at once
    { when: () => true }
  );

export type NutritionProfileInput = z.output<typeof nutritionProfileSchema>;

/** What `GET /api/v1/me/nutrition-profile` returns; only the person can read it */
export interface NutritionProfile extends NutritionProfileInput {
  /** ISO time */
  updatedAt: string;
}
