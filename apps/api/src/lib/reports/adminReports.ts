import type { Page } from "@risu/shared/page";
import type { RecipeOwner } from "@risu/shared/recipe";
import type { AdminReportDetail, AdminReportEntry, AdminReportGroup, ReportActionInput, ReportStatusFilter } from "@risu/shared/report";
import type { AppContext } from "../../context";
import type { Db } from "../../db/connection";
import type { ReportRow } from "../../db/schema";
import { shownName } from "@risu/shared/user";
import { and, desc, eq, inArray, max, sql } from "drizzle-orm";
import { collections, recipes, reports, user as userTable } from "../../db/schema";
import { banUser } from "../admin/users";
import { deletedUserId } from "../auth/account/deletedUser";
import { isBanned } from "../auth/permissions";
import { findCollection } from "../collections/collectionAccess";
import { publishCollectionChanged } from "../collections/collectionEvents";
import { CodedHttpException } from "../http/errors";
import { publishRecipeChanged } from "../recipes/recipeEvents";
import { findRecipeRow } from "../recipes/recipeRows";
import { revokeAllShareLinks } from "../shares/shareLinks";
import { ownerColumns, ownerOf, toOwner } from "../users/owners";
import { emitRecipeEvent } from "../webhooks/events";
import { closeOpenReports, closeOpenReportsOfOwner } from "./reports";

function statusWhere(status: ReportStatusFilter) {
  if (status === "closed") {
    return inArray(reports.status, ["resolved", "dismissed"]);
  }
  return eq(reports.status, status);
}

function nameOfUser(db: Db, id: string | null): RecipeOwner | null {
  const row = id ? db.select(ownerColumns).from(userTable).where(eq(userTable.id, id)).get() : undefined;
  return row ? toOwner(row) : null;
}

/**
 * The target as it is now: its title and whether an admin can still act on it. A recipe or collection that is no
 * longer public keeps the title it was reported with, since what its owner calls it now is private
 */
function currentTarget(db: Db, report: ReportRow): { title: string; ownerName: string; available: boolean } {
  if (report.targetType === "recipe") {
    const recipe = findRecipeRow(db, report.targetId);
    if (recipe) {
      // The person the report was filed against: a Household recipe passes to the manager when its owner deletes the account
      const owner = nameOfUser(db, report.targetOwnerId);
      const available = recipe.visibility === "public";
      return { title: available ? recipe.title : report.targetTitle, ownerName: owner?.displayName ?? report.targetOwnerName, available };
    }
  } else if (report.targetType === "collection") {
    const collection = findCollection(db, report.targetId);
    if (collection) {
      const owner = nameOfUser(db, collection.ownerId);
      const available = collection.visibility === "public";
      return { title: available ? collection.name : report.targetTitle, ownerName: owner?.displayName ?? report.targetOwnerName, available };
    }
  } else if (report.targetType === "user") {
    const profile = db.select().from(userTable).where(eq(userTable.id, report.targetId)).get();
    if (profile) {
      return { title: shownName(profile), ownerName: shownName(profile), available: profile.id !== deletedUserId && !isBanned(profile) };
    }
  }
  return { title: report.targetTitle, ownerName: report.targetOwnerName, available: false };
}

function toGroup(db: Db, newest: ReportRow, group: ReportRow[]): AdminReportGroup {
  const target = currentTarget(db, newest);
  return {
    id: newest.id,
    targetType: newest.targetType,
    targetId: newest.targetId,
    title: target.title,
    owner: { id: newest.targetOwnerId, username: ownerOf(db, newest.targetOwnerId).username, displayName: target.ownerName },
    available: target.available,
    status: newest.status,
    count: group.length,
    reasons: [...new Set(group.map((row) => row.reason))],
    latestAt: newest.createdAt.toISOString(),
  };
}

/**
 * One row per reported target and status, newest report first; `status` picks open, resolved, dismissed or both
 * closed kinds. A target with resolved and dismissed reports is two rows, each matching its detail (`getReport`)
 */
export function listReports(ctx: AppContext, options: { status: ReportStatusFilter; page: number; pageSize: number }): Page<AdminReportGroup> {
  const { db } = ctx;
  const where = statusWhere(options.status);
  const groups = db
    .select({ type: reports.targetType, id: reports.targetId, status: reports.status, latest: max(reports.createdAt) })
    .from(reports)
    .where(where)
    .groupBy(reports.targetType, reports.targetId, reports.status)
    .orderBy(desc(max(reports.createdAt)), reports.targetId, reports.status)
    .limit(options.pageSize)
    .offset((options.page - 1) * options.pageSize)
    .all();
  const total = db.select({ value: sql<number>`count(distinct ${reports.targetType} || ':' || ${reports.targetId} || ':' || ${reports.status})` }).from(reports).where(where).get()?.value ?? 0;
  const items = groups.map((group) => {
    const rows = db
      .select()
      .from(reports)
      .where(and(eq(reports.status, group.status), eq(reports.targetType, group.type), eq(reports.targetId, group.id)))
      .orderBy(desc(reports.createdAt), desc(reports.id))
      .all();
    return toGroup(db, rows[0]!, rows);
  });
  return { items, total, page: options.page, pageSize: options.pageSize };
}

function findReport(db: Db, id: string): ReportRow {
  const row = db.select().from(reports).where(eq(reports.id, id)).get();
  if (!row) {
    throw new CodedHttpException(404, "not_found", "Report not found");
  }
  return row;
}

function toEntry(db: Db, row: ReportRow): AdminReportEntry {
  return { id: row.id, reporter: nameOfUser(db, row.reporterId), reporterServer: row.reporterServer, reason: row.reason, note: row.note, status: row.status, createdAt: row.createdAt.toISOString() };
}

/** A report with the reports of the same target that are in the same state (open ones together, closed ones by status) */
export function getReport(ctx: AppContext, id: string): AdminReportDetail {
  const { db } = ctx;
  const report = findReport(db, id);
  const same = db
    .select()
    .from(reports)
    .where(and(eq(reports.targetType, report.targetType), eq(reports.targetId, report.targetId), eq(reports.status, report.status)))
    .orderBy(desc(reports.createdAt), desc(reports.id))
    .all();
  return {
    ...toGroup(db, same[0]!, same),
    id: report.id,
    reports: same.map((row) => toEntry(db, row)),
    resolution: report.resolution,
    resolutionNote: report.resolutionNote,
    resolvedBy: nameOfUser(db, report.resolvedBy),
    resolvedAt: report.resolvedAt?.toISOString() ?? null,
  };
}

function findOpenReport(db: Db, id: string): ReportRow {
  const report = findReport(db, id);
  if (report.status !== "open") {
    throw new CodedHttpException(409, "conflict", "This report is already closed");
  }
  return report;
}

/** Actions work on the whole target: every open report of it closes with the same outcome, by the same admin, now */
function closeGroup(ctx: AppContext, report: ReportRow, actorId: string, resolution: "dismissed" | "resolved" | "made_private" | "owner_suspended", input: ReportActionInput): AdminReportDetail {
  closeOpenReports(ctx, report.targetType, report.targetId, { resolution, note: input.note, actorId });
  return getReport(ctx, report.id);
}

export function dismissReport(ctx: AppContext, actorId: string, id: string, input: ReportActionInput): AdminReportDetail {
  return closeGroup(ctx, findOpenReport(ctx.db, id), actorId, "dismissed", input);
}

/** Closes the reports without an action here (the admin dealt with it elsewhere) */
export function resolveReport(ctx: AppContext, actorId: string, id: string, input: ReportActionInput): AdminReportDetail {
  return closeGroup(ctx, findOpenReport(ctx.db, id), actorId, "resolved", input);
}

/**
 * Admins act on public recipes and collections only; the owner can change it back, which does not reopen the reports.
 * A recipe's share links stop working too, so it is really out of reach.
 */
export function makeReportedPrivate(ctx: AppContext, actorId: string, id: string, input: ReportActionInput): AdminReportDetail {
  const report = findOpenReport(ctx.db, id);
  if (report.targetType === "collection") {
    const collection = findCollection(ctx.db, report.targetId);
    if (!collection || collection.visibility !== "public") {
      throw new CodedHttpException(409, "conflict", "The collection is not public anymore");
    }
    publishCollectionChanged(ctx, ctx.db.update(collections).set({ visibility: "private" }).where(eq(collections.id, collection.id)).returning().get());
    return closeGroup(ctx, report, actorId, "made_private", input);
  }
  if (report.targetType !== "recipe") {
    throw new CodedHttpException(400, "validation_failed", "Only reported recipes and collections can be made private");
  }
  const recipe = findRecipeRow(ctx.db, report.targetId);
  if (!recipe || recipe.visibility !== "public") {
    throw new CodedHttpException(409, "conflict", "The recipe is not public anymore");
  }
  // A newer updatedAt makes an editor the owner still has open refuse to save the old visibility back
  const updatedAt = new Date(Math.max(Date.now(), recipe.updatedAt.getTime() + 1));
  const row = ctx.db.update(recipes).set({ visibility: "private", updatedAt }).where(eq(recipes.id, recipe.id)).returning().get();
  revokeAllShareLinks(ctx.db, recipe.id);
  publishRecipeChanged(ctx, row, ["public", "private"]);
  emitRecipeEvent(ctx, "recipe.updated", row);
  return closeGroup(ctx, report, actorId, "made_private", input);
}

/**
 * The owner of the reported recipe or collection (also one the owner made private since), or the reported user, is
 * banned (permanently; the users screen lifts it) without a reason. Every open report about them or their content closes with it.
 */
export async function suspendReportedOwner(ctx: AppContext, actorId: string, id: string, input: ReportActionInput): Promise<AdminReportDetail> {
  const report = findOpenReport(ctx.db, id);
  // The owner is the one the report was filed against, also while the recipe or collection is private: hiding it
  // must not be a way to dodge a suspension. Nobody is left to suspend when it is deleted, or for a reported user
  // who is gone or already suspended.
  const recipe = report.targetType === "recipe" ? findRecipeRow(ctx.db, report.targetId) : undefined;
  const exists = report.targetType === "recipe" ? recipe !== undefined : report.targetType === "collection" ? findCollection(ctx.db, report.targetId) !== undefined : currentTarget(ctx.db, report).available;
  const ownerId = report.targetType === "user" ? report.targetId : report.targetOwnerId;
  // A Household recipe whose owner deleted the account belongs to the household's manager now, who did not publish it
  const hasPassedOn = recipe !== undefined && recipe.ownerId !== report.targetOwnerId;
  const noOwner = !exists || hasPassedOn || ownerId === deletedUserId;
  if (noOwner) {
    throw new CodedHttpException(409, "conflict", "There is no active owner to suspend");
  }
  // The note is for the admins; a ban reason would show on the owner's login page
  await banUser(ctx, actorId, ownerId, {});
  const detail = closeGroup(ctx, report, actorId, "owner_suspended", input);
  closeOpenReportsOfOwner(ctx, ownerId, { resolution: "owner_suspended", note: input.note, actorId });
  return detail;
}
