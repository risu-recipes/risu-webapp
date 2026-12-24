import type { DbCtx, ServiceCtx } from "../../context";
import { dayMs, daysFrom } from "@risu/shared/calendarDate";
import { and, isNotNull, lt, sql } from "drizzle-orm";
import { householdInvites, notifications, oauthRetiredRefreshTokens, session } from "../../db/schema";
import { every } from "./every";

/** How long rows stay that nothing needs any more */
export const keptDays = {
  /** Replaced refresh tokens of connected AIs: one that is used again ends the connection; a forgotten one is only refused */
  retiredRefreshTokens: 30,
  /** Household invites that were used, declined, revoked or expired */
  closedHouseholdInvites: 90,
  readNotifications: 180,
};

/** Deletes rows that would otherwise stay for good. Expired sessions go at once: they hold addresses and browsers of people. */
export function deleteOldRows({ db }: DbCtx, now = new Date()): void {
  const daysAgo = (days: number) => daysFrom(now, -days);
  const inviteClosedAt = sql`coalesce(${householdInvites.usedAt}, ${householdInvites.declinedAt}, ${householdInvites.revokedAt}, ${householdInvites.expiresAt})`;
  db.delete(session).where(lt(session.expiresAt, now)).run();
  db.delete(oauthRetiredRefreshTokens).where(lt(oauthRetiredRefreshTokens.retiredAt, daysAgo(keptDays.retiredRefreshTokens))).run();
  db.delete(householdInvites).where(lt(inviteClosedAt, daysAgo(keptDays.closedHouseholdInvites).getTime())).run();
  db.delete(notifications).where(and(isNotNull(notifications.readAt), lt(notifications.createdAt, daysAgo(keptDays.readNotifications)))).run();
}

/** Cleans up now and then daily; returns the function that stops it */
export function startDailyCleanup(ctx: ServiceCtx, intervalMs = dayMs): () => void {
  return every(ctx.log, { name: "Daily clean-up", area: "startup", intervalMs, run: () => deleteOldRows(ctx) });
}
