import { daysFrom } from "@risu/shared/calendarDate";

export const banDurations = ["day", "week", "month", "forever"] as const;
export type BanDuration = (typeof banDurations)[number];

const DAYS: Record<Exclude<BanDuration, "forever">, number> = { day: 1, week: 7, month: 30 };

/** When a ban of this length ends (ISO time); `undefined` is a ban without an end */
export function banExpiresAt(duration: BanDuration, now: Date = new Date()): string | undefined {
  if (duration === "forever") return undefined;
  return daysFrom(now, DAYS[duration]).toISOString();
}
