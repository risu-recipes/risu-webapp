import type { CookingHistory, CookingHistoryEntry, CookingHistoryQuery } from "@risu/shared/recipe";
import type { ServiceCtx } from "../../context";
import { shownName } from "@risu/shared/user";
import { and, desc, eq, gte, inArray, lt } from "drizzle-orm";
import { cookedElsewhere, cookedEvents, user as userTable } from "../../db/schema";
import { summariesByRef } from "../communities/peerSummaries";
import { linkableUsername, ownerColumns } from "../users/owners";
import { cookerIdsOf } from "./cooked";
import { refOf } from "./recipeRef";

/** Far more than a household cooks in the longest range; keeps one call bounded */
const maxEntries = 2000;

/** `[from, to)`, latest first. Unreadable recipes of this server are left out so private titles never show; those from elsewhere were public */
export function listCookingHistory(ctx: ServiceCtx, viewer: { id: string }, query: CookingHistoryQuery): CookingHistory {
  const cookerIds = query.scope === "household" ? cookerIdsOf(ctx.db, viewer.id) : [viewer.id];
  const cookedIn = (table: typeof cookedEvents | typeof cookedElsewhere) => and(inArray(table.userId, cookerIds), gte(table.cookedAt, new Date(query.from)), lt(table.cookedAt, new Date(query.to)));
  const here = ctx.db
    .select({ id: cookedEvents.id, recipeId: cookedEvents.recipeId, cookedAt: cookedEvents.cookedAt, cook: ownerColumns })
    .from(cookedEvents)
    .innerJoin(userTable, eq(userTable.id, cookedEvents.userId))
    .where(cookedIn(cookedEvents))
    .orderBy(desc(cookedEvents.cookedAt), desc(cookedEvents.createdAt))
    .limit(maxEntries)
    .all();
  const elsewhere = ctx.db
    .select({ id: cookedElsewhere.id, peerKey: cookedElsewhere.peerKey, recipeId: cookedElsewhere.recipeId, title: cookedElsewhere.title, cookedAt: cookedElsewhere.cookedAt, cook: ownerColumns })
    .from(cookedElsewhere)
    .innerJoin(userTable, eq(userTable.id, cookedElsewhere.userId))
    .where(cookedIn(cookedElsewhere))
    .orderBy(desc(cookedElsewhere.cookedAt))
    .limit(maxEntries)
    .all();
  const rows = [...here.map(({ recipeId, ...row }) => ({ ...row, ref: recipeId, title: null })), ...elsewhere.map(({ peerKey, recipeId, ...row }) => ({ ...row, ref: refOf(recipeId, peerKey) }))]
    .sort((a, b) => b.cookedAt.getTime() - a.cookedAt.getTime())
    .slice(0, maxEntries);
  const recipes = summariesByRef(ctx, viewer, [...new Set(rows.map(({ ref }) => ref))]);
  const shown = rows.flatMap((row) => {
    const recipe = recipes.get(row.ref) ?? null;
    const title = recipe?.title ?? row.title;
    return title === null ? [] : [{ ...row, title, recipe }];
  });
  const items = shown.map(({ id, cookedAt, cook, title, recipe }): CookingHistoryEntry => ({
    id,
    cookedAt: cookedAt.toISOString(),
    cook: { userId: cook.id, name: shownName(cook), username: linkableUsername(cook), own: cook.id === viewer.id },
    title,
    recipe,
  }));
  return { scope: query.scope, items, totals: { meals: items.length, recipes: new Set(shown.map(({ ref }) => ref)).size } };
}
