import type { Notification } from "@risu/shared/notification";
import type { ReportReason, ReportResolution } from "@risu/shared/report";

/** A button under a notification; the component knows what each does */
export type NotificationAction = "makePublic" | "dismiss" | "accept" | "decline" | "openReports" | "delete";

export interface NotificationView {
  /** Key of the sentence in `notifications`; the values fill its placeholders */
  textKey:
    | "text.public_request" |
    "text.household_invite" |
    `text.invite_accepted.${"instance" | "household"}` |
    "text.report_new" |
    `text.report_resolved.${ReportResolution}`;
  values: Record<string, string>;
  /** Placeholders that hold a key of `notifications` to translate first (e.g. the reason of a report) */
  translated: Record<string, `reasons.${ReportReason}`>;
  /** Whose initial the avatar shows; null for the instance itself (reports) */
  personName: string | null;
  actions: NotificationAction[];
}

/** What a notification says and offers, as keys and values the component translates. */
export function describeNotification(notification: Notification): NotificationView {
  switch (notification.kind) {
    case "public_request":
      return {
        textKey: "text.public_request",
        values: { name: notification.data.requesterName, title: notification.data.title },
        translated: {},
        personName: notification.data.requesterName,
        actions: ["makePublic", "dismiss"],
      };
    case "household_invite":
      return {
        textKey: "text.household_invite",
        values: { name: notification.data.inviterName, household: notification.data.householdName },
        translated: {},
        personName: notification.data.inviterName,
        actions: ["accept", "decline", "delete"],
      };
    case "invite_accepted":
      return {
        textKey: `text.invite_accepted.${notification.data.via}`,
        values: { name: notification.data.userName, household: notification.data.householdName ?? "" },
        translated: {},
        personName: notification.data.userName,
        actions: ["delete"],
      };
    case "report_new":
      return {
        textKey: "text.report_new",
        values: { title: notification.data.title },
        translated: { reason: `reasons.${notification.data.reason}` },
        personName: null,
        actions: ["openReports", "delete"],
      };
    case "report_resolved":
      return {
        textKey: `text.report_resolved.${notification.data.resolution}`,
        values: { title: notification.data.title },
        translated: {},
        personName: null,
        actions: ["delete"],
      };
  }
}

/** Where tapping a person's or recipe's name leads; null when there is nothing to open */
export function notificationLink(notification: Notification): string | null {
  switch (notification.kind) {
    case "public_request":
      return `/recipe/${encodeURIComponent(notification.data.recipeId)}`;
    case "report_new":
      return "/admin/reports";
    default:
      return null;
  }
}
