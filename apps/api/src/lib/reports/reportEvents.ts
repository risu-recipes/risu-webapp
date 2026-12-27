import type { ReportReason, ReportResolution, ReportTargetType } from "@risu/shared/report";
import type { NotifyCtx } from "../../context";
import { and, eq, ne } from "drizzle-orm";
import { user as userTable } from "../../db/schema";
import { isRealUser } from "../auth/account/deletedUser";
import { notify } from "../notifications/notify";

/** Tells every admin except the reporter; `notify` skips banned admins */
export function notifyReport(ctx: NotifyCtx, report: { reportId: string; reporterId: string | null; targetType: ReportTargetType; targetId: string; title: string; reason: ReportReason }): void {
  const admins = ctx.db.select({ id: userTable.id }).from(userTable).where(and(isRealUser, eq(userTable.role, "admin"), report.reporterId === null ? undefined : ne(userTable.id, report.reporterId))).all();
  notify(ctx, admins.map((admin) => admin.id), "report_new", { reportId: report.reportId, targetType: report.targetType, targetId: report.targetId, title: report.title, reason: report.reason });
}

/** Suspensions stay between the admins and the owner */
export function resolutionForReporter(resolution: ReportResolution): ReportResolution {
  return resolution === "owner_suspended" ? "resolved" : resolution;
}

/** Reporters hear about every outcome, also when a report closes automatically */
export function notifyReportResolved(ctx: NotifyCtx, report: { reportId: string; reporterId: string; targetType: ReportTargetType; targetId: string; title: string; resolution: ReportResolution }): void {
  notify(ctx, [report.reporterId], "report_resolved", { targetType: report.targetType, targetId: report.targetId, title: report.title, resolution: resolutionForReporter(report.resolution) });
}
