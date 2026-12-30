import type { Db } from "../../db/connection";
import { dateInZone } from "@risu/shared/calendarDate";
import { eq, inArray, max } from "drizzle-orm";
import { cookedElsewhere, cookedEvents, recipes } from "../../db/schema";
import { originalRefOf, refOf } from "../recipes/recipeRef";

/** The last day somebody cooked a recipe, by `originalRefOf`: a copy and its original elsewhere count as one */
export function lastCookedOn(db: Db, userIds: string[], timezone: string): Map<string, string> {
  const stored = db
    .select({ id: recipes.id, basedOnPeerKey: recipes.basedOnPeerKey, basedOnRecipeId: recipes.basedOnRecipeId, last: max(cookedEvents.cookedAt) })
    .from(cookedEvents)
    .innerJoin(recipes, eq(recipes.id, cookedEvents.recipeId))
    .where(inArray(cookedEvents.userId, userIds))
    .groupBy(cookedEvents.recipeId)
    .all();
  const elsewhere = db
    .select({ peerKey: cookedElsewhere.peerKey, recipeId: cookedElsewhere.recipeId, last: max(cookedElsewhere.cookedAt) })
    .from(cookedElsewhere)
    .where(inArray(cookedElsewhere.userId, userIds))
    .groupBy(cookedElsewhere.peerKey, cookedElsewhere.recipeId)
    .all();
  const days = new Map<string, string>();
  for (const { ref, last } of [...stored.map((row) => ({ ref: originalRefOf(row), last: row.last })), ...elsewhere.map((row) => ({ ref: refOf(row.recipeId, row.peerKey), last: row.last }))]) {
    if (!last) continue;
    const day = dateInZone(new Date(last), timezone);
    if (day > (days.get(ref) ?? "")) days.set(ref, day);
  }
  return days;
}
