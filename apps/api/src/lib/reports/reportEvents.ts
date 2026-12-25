import type { ReportReason, ReportResolution, ReportTargetType } from "@risu/shared/report";
import type { NotifyCtx } from "../../context";
import { and, eq, ne } from "drizzle-orm";
import { user as userTable } from "../../db/schema";
import { isRealUser } from "../auth/account/deletedUser";
import { notify } from "../notifications/notify";

/** Every admin except the reporter (none for a report from another server) hears about a new report (banned admins are skipped by `notify`) */
export function notifyReport(ctx: NotifyCtx, report: { reportId: string; reporterId: string | null; targetType: ReportTargetType; targetId: string; title: string; reason: ReportReason }): void {
  const admins = ctx.db.select({ id: userTable.id }).from(userTable).where(and(isRealUser, eq(userTable.role, "admin"), report.reporterId === null ? undefined : ne(userTable.id, report.reporterId))).all();
  notify(ctx, admins.map((admin) => admin.id), "report_new", { reportId: report.reportId, targetType: report.targetType, targetId: report.targetId, title: report.title, reason: report.reason });
}

/** What the reporter is told: that an account was suspended stays between the admins and its owner */
export function resolutionForReporter(resolution: ReportResolution): ReportResolution {
  return resolution === "owner_suspended" ? "resolved" : resolution;
}

/** The reporter hears that their report was closed, whatever the outcome (also for automatic closes) */
export function notifyReportResolved(ctx: NotifyCtx, report: { reportId: string; reporterId: string; targetType: ReportTargetType; targetId: string; title: string; resolution: ReportResolution }): void {
  notify(ctx, [report.reporterId], "report_resolved", { targetType: report.targetType, targetId: report.targetId, title: report.title, resolution: resolutionForReporter(report.resolution) });
}
