import type { RecipeCommunity } from "@risu/shared/recipe";
import type { AppContext } from "../../context";
import type { Db } from "../../db/connection";
import type { Viewer } from "./permissions";
import { userTopic } from "@risu/shared/live";
import { and, avg, count, eq, inArray } from "drizzle-orm";
import { recipeRatings } from "../../db/schema";
import { CodedHttpException } from "../http/errors";
import { publishRecipeChanged } from "./recipeEvents";
import { readableRow } from "./recipeRows";

type Ctx = Pick<AppContext, "db" | "config" | "live">;

const noRatings: RecipeCommunity = { average: null, count: 0, mine: null };

/**
 * Community rating of each recipe in two queries (aggregate and the viewer's own stars). Only public
 * recipes show one: ratings of a recipe that went private are kept but not counted.
 */
export function communityFor(db: Db, viewer: Viewer, rows: { id: string; visibility: string }[]): Map<string, RecipeCommunity> {
  const publicIds = rows.filter((row) => row.visibility === "public").map((row) => row.id);
  const result = new Map(rows.map((row) => [row.id, noRatings]));
  if (publicIds.length === 0) {
    return result;
  }
  const aggregates = db
    .select({ recipeId: recipeRatings.recipeId, average: avg(recipeRatings.stars), total: count() })
    .from(recipeRatings)
    .where(inArray(recipeRatings.recipeId, publicIds))
    .groupBy(recipeRatings.recipeId)
    .all();
  const mine = viewer
    ? new Map(db.select({ recipeId: recipeRatings.recipeId, stars: recipeRatings.stars }).from(recipeRatings).where(and(eq(recipeRatings.userId, viewer.id), inArray(recipeRatings.recipeId, publicIds))).all().map((row) => [row.recipeId, row.stars]))
    : new Map<string, number>();
  for (const row of aggregates) {
    result.set(row.recipeId, { average: Math.round(Number(row.average) * 100) / 100, count: row.total, mine: mine.get(row.recipeId) ?? null });
  }
  return result;
}

/** 404 when the viewer cannot read the recipe, 400 for their own and for ones that are not public */
function ratableRow(ctx: Ctx, viewer: { id: string }, recipeId: string) {
  const row = readableRow(ctx, viewer, recipeId);
  if (row.ownerId === viewer.id) {
    throw new CodedHttpException(400, "validation_failed", "You cannot rate your own recipe");
  }
  if (row.visibility !== "public") {
    throw new CodedHttpException(400, "validation_failed", "Only public recipes can be rated");
  }
  return row;
}

function publishRatingChanged(ctx: Ctx, viewer: { id: string }, row: { id: string; ownerId: string }): void {
  publishRecipeChanged(ctx, row, ["public"]);
  // The rater's other devices show their own stars
  ctx.live.hub.publish(userTopic(viewer.id), "changed", { resource: "recipe", id: row.id });
}

/** Sets or replaces the viewer's rating */
export function rateRecipe(ctx: Ctx, viewer: { id: string }, recipeId: string, stars: number): void {
  const row = ratableRow(ctx, viewer, recipeId);
  const values = { stars, updatedAt: new Date() };
  ctx.db.insert(recipeRatings).values({ recipeId, userId: viewer.id, ...values }).onConflictDoUpdate({ target: [recipeRatings.recipeId, recipeRatings.userId], set: values }).run();
  publishRatingChanged(ctx, viewer, row);
}

/** Removes the viewer's rating; no error when there is none */
export function unrateRecipe(ctx: Ctx, viewer: { id: string }, recipeId: string): void {
  const row = ratableRow(ctx, viewer, recipeId);
  ctx.db.delete(recipeRatings).where(and(eq(recipeRatings.recipeId, recipeId), eq(recipeRatings.userId, viewer.id))).run();
  publishRatingChanged(ctx, viewer, row);
}
