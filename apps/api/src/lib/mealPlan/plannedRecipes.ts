import type { Reader } from "../../db/connection";
import { and, between, eq, isNotNull } from "drizzle-orm";
import { mealPlanEntries } from "../../db/schema";

/** The recipes a plan holds, in `range` (both ends included) or on all its days; texts and emptied slots are left out */
export function plannedRecipesOf(db: Reader, planId: string, range?: { from: string; to: string }): { entryId: string; date: string; slotId: string; recipeId: string }[] {
  return db
    .select({ entryId: mealPlanEntries.id, date: mealPlanEntries.date, slotId: mealPlanEntries.slotId, recipeId: mealPlanEntries.recipeId })
    .from(mealPlanEntries)
    .where(and(eq(mealPlanEntries.planId, planId), isNotNull(mealPlanEntries.recipeId), range ? between(mealPlanEntries.date, range.from, range.to) : undefined))
    .all()
    .map((row) => ({ ...row, recipeId: row.recipeId! }));
}
