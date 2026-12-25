import type { Page } from "./page";
import type { ReportReason, ReportResolution, ReportTargetType } from "./report";
import { z } from "zod";
import { pageFields } from "./schemaParts";

export const notificationKinds = ["public_request", "household_invite", "invite_accepted", "report_new", "report_resolved", "webhook_paused", "community_joined"] as const;
export type NotificationKind = (typeof notificationKinds)[number];

/** Only admins get these, so only admins see them in their preferences */
export const adminNotificationKinds = ["report_new"] as const satisfies readonly NotificationKind[];

/** What each kind carries: ids to act on and the texts to show, copied so they stay readable when the source is gone */
export interface NotificationDataOf {
  /** Someone who saved the owner's recipe asks to make it public again */
  public_request: { recipeId: string; title: string; requesterName: string };
  /** `inviteId` accepts or declines it through `/household/invites/:id/accept|decline` */
  household_invite: { inviteId: string; householdName: string; inviterName: string };
  /** Someone joined through the user's invite, an instance invite or a household invite */
  invite_accepted: { via: "household" | "instance"; userName: string; householdName?: string };
  /** For admins: the report to open in the Reports list */
  report_new: { reportId: string; targetType: ReportTargetType; targetId: string; title: string; reason: ReportReason };
  /** For the reporter, whatever the outcome */
  report_resolved: { targetType: ReportTargetType; targetId: string; title: string; resolution: ReportResolution };
  /** For the webhook's owner: it switched itself off after failed deliveries in a row; `host` is the address it sends to, without path or query */
  webhook_paused: { webhookId: string; host: string };
  /** For everyone on a server that joined a community: their public recipes are on `otherServers` other servers now */
  community_joined: { communityId: string; communityName: string; otherServers: number };
}

export type NotificationData = NotificationDataOf[NotificationKind];

export type Notification = {
  [K in NotificationKind]: { id: string; kind: K; data: NotificationDataOf[K]; createdAt: string; readAt: string | null };
}[NotificationKind];

export interface NotificationList extends Page<Notification> {
  /** Unread notifications overall, whatever the filter */
  unread: number;
}

export const notificationListQuerySchema = z.object({
  unread: z.enum(["true", "false"]).default("false").transform((value) => value === "true"),
  ...pageFields({ size: 25, max: 100 }),
});

export interface NotificationChannels {
  inApp: boolean;
  email: boolean;
}

/** In-app is on and email is off until the user decides otherwise */
export const defaultNotificationChannels: NotificationChannels = { inApp: true, email: false };

export interface NotificationPreferences {
  /** False when no SMTP is set up: the screen shows a notice instead of the email switches */
  emailAvailable: boolean;
  /** Only the kinds that apply to the user (admin kinds for admins, paused webhooks for someone with a webhook) */
  kinds: Partial<Record<NotificationKind, NotificationChannels>>;
}

/** Body of `PATCH /api/v1/notifications/preferences`: only the kinds and channels that change */
export const notificationPreferencesPatchSchema = z.strictObject({
  kinds: z
    .partialRecord(z.enum(notificationKinds), z.strictObject({ inApp: z.boolean().optional(), email: z.boolean().optional() }))
    .refine((kinds) => Object.keys(kinds).length > 0, { message: "Nothing to change" }),
});
