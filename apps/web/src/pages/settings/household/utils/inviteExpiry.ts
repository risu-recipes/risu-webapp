import { dayMs } from "@risu/shared/calendarDate";

/** Whole days from `now` until the invite expires, at least 1 while it is still open */
export function daysLeft(expiresAt: string, now = new Date()): number {
  return Math.max(1, Math.ceil((new Date(expiresAt).getTime() - now.getTime()) / dayMs));
}
