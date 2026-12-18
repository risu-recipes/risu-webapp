import type { NotificationKind, NotificationList, NotificationPreferences } from "@risu/shared/notification";
import { request } from "./client";

/** The kinds and channels to change; the rest stays as it is */
export type NotificationKindsPatch = Partial<Record<NotificationKind, { inApp?: boolean; email?: boolean }>>;

const notificationPath = (id: string) => `/notifications/${encodeURIComponent(id)}`;

export function listNotifications(query: { page?: number; pageSize?: number; unread?: boolean } = {}): Promise<NotificationList> {
  return request("/notifications", { query });
}

export async function getUnreadCount(): Promise<number> {
  return (await request<{ unread: number }>("/notifications/unread-count")).unread;
}

/** The mutations answer with the unread count that is left */
export async function markNotificationRead(id: string): Promise<number> {
  return (await request<{ unread: number }>(`${notificationPath(id)}/read`, { method: "POST" })).unread;
}

export async function markAllNotificationsRead(): Promise<number> {
  return (await request<{ unread: number }>("/notifications/read-all", { method: "POST" })).unread;
}

export async function deleteNotification(id: string): Promise<number> {
  return (await request<{ unread: number }>(notificationPath(id), { method: "DELETE" })).unread;
}

export function getNotificationPreferences(): Promise<NotificationPreferences> {
  return request("/notifications/preferences");
}

export function patchNotificationPreferences(kinds: NotificationKindsPatch): Promise<NotificationPreferences> {
  return request("/notifications/preferences", { method: "PATCH", body: { kinds } });
}
