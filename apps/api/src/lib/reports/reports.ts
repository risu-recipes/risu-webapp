import type { CreatedReport, CreateReportInput, ReportResolution, ReportTargetType } from "@risu/shared/report";
import type { AppContext } from "../../context";
import type { AuthUser } from "../auth/types";
import { and, eq, sql } from "drizzle-orm";
import { reports, user as userTable } from "../../db/schema";
import { deletedUserId } from "../auth/deletedUser";
import { isBanned } from "../auth/permissions";
import { rateLimits } from "../auth/rateLimits";
import { readableCollection } from "../collections/collectionAccess";
import { CodedHttpException } from "../http/errors";
import { limitAction } from "../http/rateLimit";
import { assertCanRead } from "../recipes/permissions";
import { findRecipeRow } from "../recipes/recipeRows";
import { notifyReport, notifyReportResolved } from "./reportHooks";

type Ctx = Pick<AppContext, "db" | "config" | "live" | "mailer" | "log">;
type Db = Ctx["db"];

export function displayNameOf(user: { name: string; displayName: string | null }): string {
  return user.displayName || user.name;
}

interface Target {
  title: string;
  ownerId: string;
  ownerName: string;
}

/** What the reporter may report: public content they can see and do not own; 404 when they cannot see it */
function reportableTarget(ctx: Ctx, viewer: AuthUser, type: ReportTargetType, id: string): Target {
  if (type === "recipe") {
    const row = findRecipeRow(ctx.db, id);
    assertCanRead(ctx, viewer, row);
    if (row!.ownerId === viewer.id) {
      throw new CodedHttpException(400, "validation_failed", "You cannot report your own recipe");
    }
    if (row!.visibility !== "public") {
      throw new CodedHttpException(400, "validation_failed", "Only public recipes can be reported");
    }
    const owner = ctx.db.select().from(userTable).where(eq(userTable.id, row!.ownerId)).get()!;
    return { title: row!.title, ownerId: owner.id, ownerName: displayNameOf(owner) };
  }
  if (type === "user") {
    const profile = ctx.db.select().from(userTable).where(eq(userTable.id, id)).get();
    if (!profile || profile.id === deletedUserId || isBanned(profile)) {
      throw new CodedHttpException(404, "not_found", "User not found");
    }
    if (profile.id === viewer.id) {
      throw new CodedHttpException(400, "validation_failed", "You cannot report yourself");
    }
    return { title: displayNameOf(profile), ownerId: profile.id, ownerName: displayNameOf(profile) };
  }
  const collection = readableCollection(ctx, viewer, id);
  if (collection.ownerId === viewer.id) {
    throw new CodedHttpException(400, "validation_failed", "You cannot report your own collection");
  }
  if (collection.visibility !== "public") {
    throw new CodedHttpException(400, "validation_failed", "Only public collections can be reported");
  }
  const owner = ctx.db.select().from(userTable).where(eq(userTable.id, collection.ownerId)).get()!;
  return { title: collection.name, ownerId: owner.id, ownerName: displayNameOf(owner) };
}

/**
 * Files a report. Signed-in, not banned (the route checks); one open report per reporter and target (409),
 * a handful per 15 minutes per reporter (429). The owner never learns who reported.
 */
export function createReport(ctx: Ctx, viewer: AuthUser, input: CreateReportInput): CreatedReport {
  const target = reportableTarget(ctx, viewer, input.targetType, input.targetId);
  const open = ctx.db
    .select({ id: reports.id })
    .from(reports)
    .where(and(eq(reports.reporterId, viewer.id), eq(reports.targetType, input.targetType), eq(reports.targetId, input.targetId), eq(reports.status, "open")))
    .get();
  if (open) {
    throw new CodedHttpException(409, "conflict", "You already reported this");
  }
  limitAction(ctx, `report:${viewer.id}`, rateLimits.report, "You sent too many reports, try again later");
  const row = ctx.db
    .insert(reports)
    .values({
      reporterId: viewer.id,
      targetType: input.targetType,
      targetId: input.targetId,
      targetTitle: target.title,
      targetOwnerId: target.ownerId,
      targetOwnerName: target.ownerName,
      reason: input.reason,
      note: input.note || null,
    })
    .returning()
    .get();
  notifyReport(ctx, { reportId: row.id, reporterId: viewer.id, targetType: row.targetType, targetId: row.targetId, title: row.targetTitle, reason: row.reason });
  return { id: row.id, createdAt: row.createdAt.toISOString() };
}

export interface CloseOptions {
  resolution: ReportResolution;
  note?: string | null;
  /** Null for automatic closes */
  actorId?: string | null;
  now?: Date;
}

/** Closes every open report of a target in one go and tells the reporters; returns how many were closed */
export function closeOpenReports(ctx: Pick<Ctx, "db" | "config" | "live" | "mailer" | "log">, type: ReportTargetType, targetId: string, options: CloseOptions): number {
  const closed = ctx.db
    .update(reports)
    .set({
      status: options.resolution === "dismissed" ? "dismissed" : "resolved",
      resolution: options.resolution,
      resolutionNote: options.note || null,
      resolvedBy: options.actorId ?? null,
      resolvedAt: options.now ?? new Date(),
    })
    .where(and(eq(reports.targetType, type), eq(reports.targetId, targetId), eq(reports.status, "open")))
    .returning()
    .all();
  for (const row of closed) {
    if (row.reporterId) {
      notifyReportResolved(ctx, { reportId: row.id, reporterId: row.reporterId, targetType: row.targetType, targetId: row.targetId, title: row.targetTitle, resolution: options.resolution });
    }
  }
  return closed.length;
}

/** Reported targets with an open report, as the Reports tab counts them */
export function countOpenReportTargets(db: Db): number {
  return db.select({ value: sql<number>`count(distinct ${reports.targetType} || ':' || ${reports.targetId})` }).from(reports).where(eq(reports.status, "open")).get()?.value ?? 0;
}

/**
 * Account deletion. Reports about the profile, the collections and the deleted (non-public) recipes close (nothing
 * left to act on); this runs after the recipes are removed. Public recipes stay as recipes of the
 * "deleted user" placeholder and their open reports stay open: the admin can still make them private, only "suspend
 * the owner" no longer applies. Every report about the user's content then names the placeholder, not the person.
 * Reports the user filed keep existing; their reporter becomes null through the foreign key.
 */
export function settleReportsOfUser(ctx: Pick<Ctx, "db" | "config" | "live" | "mailer" | "log">, userId: string): void {
  closeOpenReports(ctx, "user", userId, { resolution: "target_gone" });
  // Their collections go with the account
  const collectionIds = ctx.db
    .selectDistinct({ id: reports.targetId })
    .from(reports)
    .where(and(eq(reports.targetType, "collection"), eq(reports.targetOwnerId, userId), eq(reports.status, "open")))
    .all();
  for (const { id } of collectionIds) {
    closeOpenReports(ctx, "collection", id, { resolution: "target_gone" });
  }
  // Their recipes that were not public (anymore) went with the account too
  const recipeIds = ctx.db
    .selectDistinct({ id: reports.targetId })
    .from(reports)
    .where(and(eq(reports.targetType, "recipe"), eq(reports.targetOwnerId, userId), eq(reports.status, "open")))
    .all();
  for (const { id } of recipeIds) {
    if (!findRecipeRow(ctx.db, id)) {
      closeReportsOfRecipe(ctx, id);
    }
  }
  ctx.db.update(reports).set({ targetTitle: "Deleted user" }).where(and(eq(reports.targetType, "user"), eq(reports.targetId, userId))).run();
  ctx.db.update(reports).set({ targetOwnerId: deletedUserId, targetOwnerName: "Deleted user" }).where(eq(reports.targetOwnerId, userId)).run();
}

/**
 * Open reports on a deleted recipe close by themselves. A recipe that only turned private keeps its reports open
 * (shown as not available), so an owner cannot shake them off by hiding it for a moment.
 */
export function closeReportsOfRecipe(ctx: Pick<Ctx, "db" | "config" | "live" | "mailer" | "log">, recipeId: string): void {
  closeOpenReports(ctx, "recipe", recipeId, { resolution: "target_gone" });
}

/** Open reports on a deleted collection close by themselves; a private one keeps them, as for recipes */
export function closeReportsOfCollection(ctx: Pick<Ctx, "db" | "config" | "live" | "mailer" | "log">, collectionId: string): void {
  closeOpenReports(ctx, "collection", collectionId, { resolution: "target_gone" });
}

/** Closes the open reports about a user and all their content (recipes, collections), e.g. after suspending them */
export function closeOpenReportsOfOwner(ctx: Pick<Ctx, "db" | "config" | "live" | "mailer" | "log">, ownerId: string, options: CloseOptions): number {
  const targets = ctx.db
    .selectDistinct({ type: reports.targetType, id: reports.targetId })
    .from(reports)
    .where(and(eq(reports.targetOwnerId, ownerId), eq(reports.status, "open")))
    .all();
  return targets.reduce((closed, target) => closed + closeOpenReports(ctx, target.type, target.id, options), 0);
}
