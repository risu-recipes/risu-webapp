import type { DbCtx, ServiceCtx } from "../../context";
import { dayMs, daysFrom } from "@risu/shared/calendarDate";
import { and, isNotNull, lt, sql } from "drizzle-orm";
import { householdInvites, notifications, oauthRetiredRefreshTokens, session } from "../../db/schema";
import { every } from "./every";

export const keptDays = {
  /**
   * Replaced refresh tokens of connected AIs. Using one again ends the connection, but once deleted here it is
   * only refused
   */
  retiredRefreshTokens: 30,
  closedHouseholdInvites: 90,
  readNotifications: 180,
};

/** Expired sessions go at once: they hold addresses and browsers */
export function deleteOldRows({ db }: DbCtx, now = new Date()): void {
  const daysAgo = (days: number) => daysFrom(now, -days);
  const inviteClosedAt = sql`coalesce(${householdInvites.usedAt}, ${householdInvites.declinedAt}, ${householdInvites.revokedAt}, ${householdInvites.expiresAt})`;
  db.delete(session).where(lt(session.expiresAt, now)).run();
  db.delete(oauthRetiredRefreshTokens).where(lt(oauthRetiredRefreshTokens.retiredAt, daysAgo(keptDays.retiredRefreshTokens))).run();
  db.delete(householdInvites).where(lt(inviteClosedAt, daysAgo(keptDays.closedHouseholdInvites).getTime())).run();
  db.delete(notifications).where(and(isNotNull(notifications.readAt), lt(notifications.createdAt, daysAgo(keptDays.readNotifications)))).run();
}

/** Returns the stop function */
export function startDailyCleanup(ctx: ServiceCtx, intervalMs = dayMs): () => void {
  return every(ctx.log, { name: "Daily clean-up", area: "startup", intervalMs, run: () => deleteOldRows(ctx) });
}
