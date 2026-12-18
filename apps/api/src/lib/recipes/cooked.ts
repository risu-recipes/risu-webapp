import type { CookedEvent } from "@risu/shared/recipe";
import type { AppContext } from "../../context";
import type { Db } from "../../db/connection";
import type { Viewer } from "./permissions";
import { householdTopic, userTopic } from "@risu/shared/live";
import { and, desc, eq, inArray, max } from "drizzle-orm";
import { cookedEvents, householdMembers, user as userTable } from "../../db/schema";
import { CodedHttpException } from "../http/errors";
import { linkableUsername, ownerColumns } from "../users/owners";
import { emitCooked } from "../webhooks/events";
import { householdIdOf } from "./permissions";
import { readableRow } from "./recipeRows";

type Ctx = Pick<AppContext, "db" | "config" | "live" | "webhooks">;

/** Whose "cooked it" counts for a viewer: their own and their household members' */
export function cookerIdsOf(db: Db, userId: string): string[] {
  const household = householdIdOf(db, userId);
  if (!household) {
    return [userId];
  }
  return db.select({ id: householdMembers.userId }).from(householdMembers).where(eq(householdMembers.householdId, household)).all().map((row) => row.id);
}

/** Latest cooked time of each recipe (ISO), for the viewer and their household, in one query; recipes never cooked are missing */
export function lastCookedFor(db: Db, viewer: Viewer, recipeIds: string[]): Map<string, string> {
  if (!viewer || recipeIds.length === 0) {
    return new Map();
  }
  const rows = db
    .select({ recipeId: cookedEvents.recipeId, last: max(cookedEvents.cookedAt) })
    .from(cookedEvents)
    .where(and(inArray(cookedEvents.recipeId, recipeIds), inArray(cookedEvents.userId, cookerIdsOf(db, viewer.id))))
    .groupBy(cookedEvents.recipeId)
    .all();
  return new Map(rows.flatMap((row) => (row.last ? [[row.recipeId, new Date(row.last).toISOString()] as const] : [])));
}

/** Tells the viewer's devices and their household's to reload the recipe */
function publishCookedChanged(ctx: Ctx, userId: string, recipeId: string): void {
  const payload = { resource: "recipe", id: recipeId };
  ctx.live.hub.publish(userTopic(userId), "changed", payload);
  const household = householdIdOf(ctx.db, userId);
  if (household) {
    ctx.live.hub.publish(householdTopic(household), "changed", payload);
  }
}

/** Allows a little clock difference between the device and the server */
const futureToleranceMs = 60_000;

export function logCooked(ctx: Ctx, viewer: { id: string }, recipeId: string, cookedAt: string | undefined): CookedEvent {
  const recipe = readableRow(ctx, viewer, recipeId);
  const when = cookedAt ? new Date(cookedAt) : new Date();
  if (when.getTime() > Date.now() + futureToleranceMs) {
    throw new CodedHttpException(400, "validation_failed", "A recipe cannot be cooked in the future");
  }
  const row = ctx.db.insert(cookedEvents).values({ userId: viewer.id, recipeId: recipe.id, householdId: householdIdOf(ctx.db, viewer.id), cookedAt: when }).returning().get();
  publishCookedChanged(ctx, viewer.id, recipe.id);
  emitCooked(ctx, viewer.id, recipe, when);
  const cook = ctx.db.select(ownerColumns).from(userTable).where(eq(userTable.id, viewer.id)).get()!;
  return { id: row.id, recipeId: row.recipeId, userId: row.userId, userName: cook.displayName || cook.name, username: linkableUsername(cook), cookedAt: row.cookedAt.toISOString(), own: true };
}

/** The viewer's own history of the recipe and their household members', latest first */
export function listCooked(ctx: Ctx, viewer: { id: string }, recipeId: string): CookedEvent[] {
  readableRow(ctx, viewer, recipeId);
  const rows = ctx.db
    .select({ event: cookedEvents, cook: ownerColumns })
    .from(cookedEvents)
    .innerJoin(userTable, eq(userTable.id, cookedEvents.userId))
    .where(and(eq(cookedEvents.recipeId, recipeId), inArray(cookedEvents.userId, cookerIdsOf(ctx.db, viewer.id))))
    .orderBy(desc(cookedEvents.cookedAt), desc(cookedEvents.createdAt))
    .limit(200)
    .all();
  return rows.map(({ event, cook }) => ({
    id: event.id,
    recipeId: event.recipeId,
    userId: event.userId,
    userName: cook.displayName || cook.name,
    username: linkableUsername(cook),
    cookedAt: event.cookedAt.toISOString(),
    own: event.userId === viewer.id,
  }));
}

/** Only your own entries can be deleted; a household member's is visible but 403 */
export function deleteCooked(ctx: Ctx, viewer: { id: string }, recipeId: string, eventId: string): void {
  readableRow(ctx, viewer, recipeId);
  const event = ctx.db.select().from(cookedEvents).where(and(eq(cookedEvents.id, eventId), eq(cookedEvents.recipeId, recipeId))).get();
  if (!event || !cookerIdsOf(ctx.db, viewer.id).includes(event.userId)) {
    throw new CodedHttpException(404, "not_found", "Entry not found");
  }
  if (event.userId !== viewer.id) {
    throw new CodedHttpException(403, "forbidden", "You can only delete your own entries");
  }
  ctx.db.delete(cookedEvents).where(eq(cookedEvents.id, eventId)).run();
  publishCookedChanged(ctx, viewer.id, recipeId);
}
