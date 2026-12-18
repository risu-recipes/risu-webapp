import type { Context } from "hono";
import type { AppContext } from "../context";
import { notificationListQuerySchema, notificationPreferencesPatchSchema } from "@risu/shared/notification";
import { currentUser } from "../lib/auth/permissions";
import { parseJsonBody } from "../lib/http/parseBody";
import { deleteNotification, listNotifications, markAllRead, markRead, unreadCount } from "../lib/notifications/notifications";
import { getPreferences, updatePreferences } from "../lib/notifications/preferences";

const notificationId = (c: Context) => c.req.param("id") ?? "";

export function getNotifications(ctx: AppContext) {
  return (c: Context) => c.json(listNotifications(ctx, currentUser(c).id, notificationListQuerySchema.parse(c.req.query())));
}

export function getUnreadCount(ctx: AppContext) {
  return (c: Context) => c.json({ unread: unreadCount(ctx.db, currentUser(c).id) });
}

export function postRead(ctx: AppContext) {
  return (c: Context) => c.json({ unread: markRead(ctx, currentUser(c).id, notificationId(c)) });
}

export function postReadAll(ctx: AppContext) {
  return (c: Context) => c.json({ unread: markAllRead(ctx, currentUser(c).id) });
}

export function removeNotification(ctx: AppContext) {
  return (c: Context) => c.json({ unread: deleteNotification(ctx, currentUser(c).id, notificationId(c)) });
}

export function getNotificationPreferences(ctx: AppContext) {
  return (c: Context) => c.json(getPreferences(ctx, currentUser(c)));
}

export function patchNotificationPreferences(ctx: AppContext) {
  return async (c: Context) => c.json(updatePreferences(ctx, currentUser(c), notificationPreferencesPatchSchema.parse(await parseJsonBody(c))));
}
