import type { Notification, NotificationList } from "@risu/shared/notification";
import type { NotifyCtx, ServiceCtx } from "../../context";
import type { Db } from "../../db/connection";
import type { NotificationRow } from "../../db/schema";
import { and, count, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { notifications } from "../../db/schema";
import { CodedHttpException } from "../http/errors";
import { tellDevices } from "../live/tellDevices";

export function unreadCount(db: Db, userId: string): number {
  return db.select({ value: count() }).from(notifications).where(and(eq(notifications.userId, userId), isNull(notifications.readAt))).get()?.value ?? 0;
}

export function toNotification(row: NotificationRow): Notification {
  return { id: row.id, kind: row.kind, data: row.data, createdAt: row.createdAt.toISOString(), readAt: row.readAt?.toISOString() ?? null } as Notification;
}

export function listNotifications(ctx: ServiceCtx, userId: string, options: { unread: boolean; page: number; pageSize: number }): NotificationList {
  const where = and(eq(notifications.userId, userId), options.unread ? isNull(notifications.readAt) : undefined);
  const total = ctx.db.select({ value: count() }).from(notifications).where(where).get()?.value ?? 0;
  const rows = ctx.db
    .select()
    .from(notifications)
    .where(where)
    .orderBy(desc(notifications.createdAt), desc(notifications.id))
    .limit(options.pageSize)
    .offset((options.page - 1) * options.pageSize)
    .all();
  return { items: rows.map(toNotification), total, page: options.page, pageSize: options.pageSize, unread: unreadCount(ctx.db, userId) };
}

/** The user's devices update their badge; returns the count */
export function publishUnread(ctx: NotifyCtx, userId: string): number {
  const unread = unreadCount(ctx.db, userId);
  tellDevices(ctx, { userIds: [userId] }, { resource: "notifications", unread });
  return unread;
}

function assertOwn(ctx: ServiceCtx, userId: string, id: string): void {
  if (!ctx.db.select({ id: notifications.id }).from(notifications).where(and(eq(notifications.id, id), eq(notifications.userId, userId))).get()) {
    throw new CodedHttpException(404, "not_found", "Notification not found");
  }
}

/** Idempotent; returns the new unread count */
export function markRead(ctx: ServiceCtx, userId: string, id: string, now = new Date()): number {
  assertOwn(ctx, userId, id);
  ctx.db.update(notifications).set({ readAt: now }).where(and(eq(notifications.id, id), isNull(notifications.readAt))).run();
  return publishUnread(ctx, userId);
}

export function markAllRead(ctx: ServiceCtx, userId: string, now = new Date()): number {
  ctx.db.update(notifications).set({ readAt: now }).where(and(eq(notifications.userId, userId), isNull(notifications.readAt))).run();
  return publishUnread(ctx, userId);
}

export function deleteNotification(ctx: ServiceCtx, userId: string, id: string): number {
  assertOwn(ctx, userId, id);
  ctx.db.delete(notifications).where(eq(notifications.id, id)).run();
  return publishUnread(ctx, userId);
}

/**
 * Takes away the invite notifications of household invites that can no longer be used (revoked, declined, used or
 * gone), so nobody is left with Accept and Decline buttons that only fail; the badges of the people concerned update.
 */
export function deleteHouseholdInviteNotifications(ctx: ServiceCtx, inviteIds: string[]): void {
  if (inviteIds.length === 0) {
    return;
  }
  const rows = ctx.db
    .delete(notifications)
    .where(and(eq(notifications.kind, "household_invite"), inArray(sql`json_extract(${notifications.data}, '$.inviteId')`, inviteIds)))
    .returning({ userId: notifications.userId })
    .all();
  for (const userId of new Set(rows.map((row) => row.userId))) {
    publishUnread(ctx, userId);
  }
}
