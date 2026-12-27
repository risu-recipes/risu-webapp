import { dayMs } from "@risu/shared/calendarDate";

/** At least 1 while the invite is still open */
export function daysLeft(expiresAt: string, now = new Date()): number {
  return Math.max(1, Math.ceil((new Date(expiresAt).getTime() - now.getTime()) / dayMs));
}
