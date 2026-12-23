import type { ExportedReport, ExportedWebhook } from "@risu/shared/export";
import type { Notification } from "@risu/shared/notification";
import type { ExportedShareLink } from "@risu/shared/share";
import type { DbConfigCtx, DbCtx } from "../../context";
import { desc, eq } from "drizzle-orm";
import { notifications, reports } from "../../db/schema";
import { toNotification } from "../notifications/notifications";
import { listMyShareLinks } from "../shares/shareLinks";
import { listWebhooks } from "../webhooks/webhooks";

export function exportNotifications({ db }: DbCtx, userId: string): Notification[] {
  return db.select().from(notifications).where(eq(notifications.userId, userId)).orderBy(desc(notifications.createdAt), desc(notifications.id)).all().map(toNotification);
}

/** The reports the user sent; who handled them and the moderators' notes are theirs, not the reporter's */
export function exportReports({ db }: DbCtx, userId: string): ExportedReport[] {
  return db
    .select()
    .from(reports)
    .where(eq(reports.reporterId, userId))
    .orderBy(desc(reports.createdAt), desc(reports.id))
    .all()
    .map((row) => ({
      id: row.id,
      targetType: row.targetType,
      targetId: row.targetId,
      targetTitle: row.targetTitle,
      targetOwnerName: row.targetOwnerName,
      reason: row.reason,
      note: row.note,
      status: row.status,
      resolution: row.resolution,
      createdAt: row.createdAt.toISOString(),
      resolvedAt: row.resolvedAt?.toISOString() ?? null,
    }));
}

/** Without the signing secrets: whoever holds the file could sign events as this server */
export function exportWebhooks(ctx: DbConfigCtx, userId: string): ExportedWebhook[] {
  return listWebhooks(ctx, userId).map(({ id, url, events, active, disabledReason, createdAt }) => ({ id, url, events, active, disabledReason, createdAt }));
}

/** Without the links themselves: whoever holds the file could open the recipes with them */
export function exportShareLinks(ctx: DbConfigCtx, userId: string): ExportedShareLink[] {
  return listMyShareLinks(ctx, userId, { showsUrls: false }).map(({ url: _url, ...link }) => link);
}
