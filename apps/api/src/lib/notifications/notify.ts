import type { NotificationDataOf, NotificationKind } from "@risu/shared/notification";
import type { NotifyCtx } from "../../context";
import type { MailKind } from "../email/templates";
import { inArray } from "drizzle-orm";
import { notifications, user as userTable } from "../../db/schema";
import { deletedUserId } from "../auth/account/deletedUser";
import { isBanned } from "../auth/permissions";
import { appUrl } from "../config/appUrl";
import { sendNotificationMail, sendQuietly } from "../email/mails";
import { publishUnread } from "./notifications";
import { channelsFor } from "./preferences";

type MailParts = { kind: Extract<MailKind, `notify${string}`>; values: Record<string, string>; path: string };

export function mailParts<K extends NotificationKind>(kind: K, data: NotificationDataOf[K]): MailParts {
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
    case "community_joined":
      return { kind: "notifyCommunityJoined", values: { community: d.communityName! }, path: "/discover" };
    case "webhook_paused":
      return { kind: "notifyWebhookPaused", values: { host: d.host! }, path: "/settings/webhooks" };
    case "report_resolved":
      // Closed on its own (made private, deleted or the owner left), so no admin looked at it
      return { kind: d.resolution === "target_gone" ? "notifyReportTargetGone" : "notifyReportResolved", values: { title: d.title! }, path: "/notifications" };
  }
}

/** In-app and/or email per preferences (in-app on, email off by default). Mail failures never throw. */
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
      publishUnread(ctx, recipient.id);
    }
    // Not to an unconfirmed address: it may be a stranger's, and the sender chose part of the text (a household's
    // name)
    if (email && ctx.mailer.enabled && recipient.emailVerified) {
      const parts = mailParts(kind, data);
      const link = appUrl(ctx.config, parts.path);
      void sendQuietly(ctx.log, () => sendNotificationMail(ctx, { to: recipient.email, userLocale: recipient.locale, mail: { kind: parts.kind, values: parts.values, link } }));
    }
  }
}
