import type { CookingHistory, CookingHistoryEntry, CookingHistoryQuery } from "@risu/shared/recipe";
import type { ServiceCtx } from "../../context";
import { shownName } from "@risu/shared/user";
import { and, desc, eq, gte, inArray, lt } from "drizzle-orm";
import { cookedEvents, user as userTable } from "../../db/schema";
import { linkableUsername, ownerColumns } from "../users/owners";
import { cookerIdsOf } from "./cooked";
import { summariesFor } from "./recipeView";

/** Far more than a household cooks in the longest range; keeps one call bounded */
const maxEntries = 2000;

/**
 * What the viewer (`scope: me`) or their household (`scope: household`) cooked in `[from, to)`, latest first.
 * Entries of recipes the viewer cannot read are left out, so a household member's private recipe never shows
 * its title; the totals count what is returned.
 */
export function listCookingHistory(ctx: ServiceCtx, viewer: { id: string }, query: CookingHistoryQuery): CookingHistory {
  const cookerIds = query.scope === "household" ? cookerIdsOf(ctx.db, viewer.id) : [viewer.id];
  const rows = ctx.db
    .select({ event: cookedEvents, cook: ownerColumns })
    .from(cookedEvents)
    .innerJoin(userTable, eq(userTable.id, cookedEvents.userId))
    .where(and(inArray(cookedEvents.userId, cookerIds), gte(cookedEvents.cookedAt, new Date(query.from)), lt(cookedEvents.cookedAt, new Date(query.to))))
    .orderBy(desc(cookedEvents.cookedAt), desc(cookedEvents.createdAt))
    .limit(maxEntries)
    .all();
  const recipes = summariesFor(ctx, viewer, [...new Set(rows.map((row) => row.event.recipeId))]);
  const items = rows.flatMap(({ event, cook }): CookingHistoryEntry[] => {
    const recipe = recipes.get(event.recipeId);
    return recipe
      ? [{ id: event.id, cookedAt: event.cookedAt.toISOString(), cook: { userId: cook.id, name: shownName(cook), username: linkableUsername(cook), own: cook.id === viewer.id }, recipe }]
      : [];
  });
  return { scope: query.scope, items, totals: { meals: items.length, recipes: new Set(items.map((item) => item.recipe.id)).size } };
}
