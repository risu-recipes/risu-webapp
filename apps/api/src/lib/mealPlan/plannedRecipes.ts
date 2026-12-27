import type { Reader } from "../../db/connection";
import { and, between, eq, isNotNull } from "drizzle-orm";
import { mealPlanEntries } from "../../db/schema";

/** `range` is inclusive; texts and emptied slots are skipped */
export function plannedRecipesOf(db: Reader, planId: string, range?: { from: string; to: string }): { entryId: string; date: string; slotId: string; recipeId: string }[] {
  return db
    .select({ entryId: mealPlanEntries.id, date: mealPlanEntries.date, slotId: mealPlanEntries.slotId, recipeId: mealPlanEntries.recipeId })
    .from(mealPlanEntries)
    .where(and(eq(mealPlanEntries.planId, planId), isNotNull(mealPlanEntries.recipeId), range ? between(mealPlanEntries.date, range.from, range.to) : undefined))
    .all()
    .map((row) => ({ ...row, recipeId: row.recipeId! }));
}
