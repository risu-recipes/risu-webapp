import type { NotificationDataOf, NotificationKind } from "@risu/shared/notification";
import type { AppContext } from "../../context";
import type { MailKind } from "../email/templates";
import { notificationsResource, userTopic } from "@risu/shared/live";
import { inArray } from "drizzle-orm";
import { notifications, user as userTable } from "../../db/schema";
import { deletedUserId } from "../auth/deletedUser";
import { isBanned } from "../auth/permissions";
import { sendNotificationMail, sendQuietly } from "../email/mails";
import { unreadCount } from "./notifications";
import { channelsFor } from "./preferences";

export type NotifyCtx = Pick<AppContext, "db" | "config" | "live" | "mailer" | "log">;

type MailParts = { kind: Extract<MailKind, `notify${string}`>; values: Record<string, string>; path: string };

function mailParts<K extends NotificationKind>(kind: K, data: NotificationDataOf[K]): MailParts {
  const d = data as Record<string, string | undefined>;
  switch (kind) {
    case "public_request":
      return { kind: "notifyPublicRequest", values: { who: d.requesterName!, title: d.title! }, path: "/notifications" };
    case "household_invite":
      return { kind: "notifyHouseholdInvite", values: { who: d.inviterName!, household: d.householdName! }, path: "/notifications" };
    case "invite_accepted":
      return { kind: "notifyInviteAccepted", values: { who: d.userName! }, path: "/notifications" };
    case "report_new":
      return { kind: "notifyReportNew", values: { title: d.title!, reason: d.reason! }, path: "/admin/reports" };
    case "webhook_paused":
      return { kind: "notifyWebhookPaused", values: { host: d.host! }, path: "/settings/webhooks" };
    default:
      // Closed on its own (made private, deleted or the owner left), so no admin looked at it
      return { kind: d.resolution === "target_gone" ? "notifyReportTargetGone" : "notifyReportResolved", values: { title: d.title! }, path: "/notifications" };
  }
}

/**
 * The one way to tell people something. Each recipient gets an in-app notification and/or an email as their
 * preferences say (in-app on and email off until they change it; email also needs SMTP). Banned users, the
 * "deleted user" placeholder and unknown ids get nothing. Mail failures are logged, never thrown.
 */
export function notify<K extends NotificationKind>(ctx: NotifyCtx, userIds: string[], kind: K, data: NotificationDataOf[K]): void {
  const ids = [...new Set(userIds)].filter((id) => id !== deletedUserId);
  if (ids.length === 0) {
    return;
  }
  const recipients = ctx.db.select().from(userTable).where(inArray(userTable.id, ids)).all().filter((row) => !isBanned(row));
  const channels = channelsFor(ctx.db, recipients.map((row) => row.id), kind);
  for (const recipient of recipients) {
    const { inApp, email } = channels.get(recipient.id)!;
    if (inApp) {
      ctx.db.insert(notifications).values({ userId: recipient.id, kind, data }).run();
      ctx.live.hub.publish(userTopic(recipient.id), "changed", { resource: notificationsResource, unread: unreadCount(ctx.db, recipient.id) });
    }
    if (email && ctx.mailer.enabled) {
      const parts = mailParts(kind, data);
      const link = `${ctx.config.server.public_url.replace(/\/$/, "")}${parts.path}`;
      void sendQuietly(ctx.log, () => sendNotificationMail(ctx, { to: recipient.email, userLocale: recipient.locale, mail: { kind: parts.kind, values: parts.values, link } }));
    }
  }
}
