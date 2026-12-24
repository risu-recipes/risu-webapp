import type { NotificationList, NotificationPreferences, notificationPreferencesPatchSchema } from "@risu/shared/notification";
import type { z } from "zod";
import { request } from "./client";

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

/** Changes the given kinds and channels; the rest stays as it is */
export function patchNotificationPreferences(kinds: z.input<typeof notificationPreferencesPatchSchema>["kinds"]): Promise<NotificationPreferences> {
  return request("/notifications/preferences", { method: "PATCH", body: { kinds } });
}
