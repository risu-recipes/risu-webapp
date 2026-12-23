import type { NutritionProfile, NutritionProfileInput } from "@risu/shared/nutrition/profile";
import type { DbCtx } from "../../context";
import { eq } from "drizzle-orm";
import { nutritionProfiles } from "../../db/schema";

type Row = typeof nutritionProfiles.$inferSelect;

function toProfile({ userId: _userId, updatedAt, ...fields }: Row): NutritionProfile {
  return { ...fields, updatedAt: updatedAt.toISOString() };
}

/** The person's own daily needs, or null when they never set them. Only ever read for the signed-in person */
export function getNutritionProfile({ db }: DbCtx, userId: string): NutritionProfile | null {
  const row = db.select().from(nutritionProfiles).where(eq(nutritionProfiles.userId, userId)).get();
  return row ? toProfile(row) : null;
}

/** Replaces the whole profile. An own number counts as it is, so it has no goal */
export function setNutritionProfile({ db }: DbCtx, userId: string, input: NutritionProfileInput): NutritionProfile {
  const values = { ...input, goalPercent: input.ownKcal === null ? input.goalPercent : null, updatedAt: new Date() };
  const row = db
    .insert(nutritionProfiles)
    .values({ userId, ...values })
    .onConflictDoUpdate({ target: nutritionProfiles.userId, set: values })
    .returning()
    .get();
  return toProfile(row);
}

export function removeNutritionProfile({ db }: DbCtx, userId: string): void {
  db.delete(nutritionProfiles).where(eq(nutritionProfiles.userId, userId)).run();
}
