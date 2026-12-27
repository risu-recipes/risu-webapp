import type { Page } from "./page";
import type { ReportReason, ReportResolution, ReportTargetType } from "./report";
import { z } from "zod";
import { pageFields } from "./schemaParts";

export const notificationKinds = ["public_request", "household_invite", "invite_accepted", "report_new", "report_resolved", "webhook_paused", "community_joined"] as const;
export type NotificationKind = (typeof notificationKinds)[number];

/** Also shown only to admins in preferences */
export const adminNotificationKinds = ["report_new"] as const satisfies readonly NotificationKind[];

/** Texts are copied to stay readable when the source is gone */
export interface NotificationDataOf {
  /** Someone who saved the owner's recipe asks to make it public again */
  public_request: { recipeId: string; title: string; requesterName: string };
  /** For `/household/invites/:id/accept|decline` */
  household_invite: { inviteId: string; householdName: string; inviterName: string };
  /** Instance or household invite */
  invite_accepted: { via: "household" | "instance"; userName: string; householdName?: string };
  /** Admins only */
  report_new: { reportId: string; targetType: ReportTargetType; targetId: string; title: string; reason: ReportReason };
  report_resolved: { targetType: ReportTargetType; targetId: string; title: string; resolution: ReportResolution };
  /** Webhook auto-disabled after failures; `host` has no path or query */
  webhook_paused: { webhookId: string; host: string };
  community_joined: { communityId: string; communityName: string; otherServers: number };
}

export type NotificationData = NotificationDataOf[NotificationKind];

export type Notification = {
  [K in NotificationKind]: { id: string; kind: K; data: NotificationDataOf[K]; createdAt: string; readAt: string | null };
}[NotificationKind];

export interface NotificationList extends Page<Notification> {
  /** All unread notifications, whatever the filter */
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

/** Default until the user decides */
export const defaultNotificationChannels: NotificationChannels = { inApp: true, email: false };

export interface NotificationPreferences {
  /** False without SMTP */
  emailAvailable: boolean;
  /** Only kinds that apply to the user */
  kinds: Partial<Record<NotificationKind, NotificationChannels>>;
}

/** Only what changes */
export const notificationPreferencesPatchSchema = z.strictObject({
  kinds: z
    .partialRecord(z.enum(notificationKinds), z.strictObject({ inApp: z.boolean().optional(), email: z.boolean().optional() }))
    .refine((kinds) => Object.keys(kinds).length > 0, { message: "Nothing to change" }),
});
