import type { CookedEvent } from "@risu/shared/recipe";
import { intlLocale } from "../../i18n/i18n";

export interface CookedStats {
  count: number;
  /** ISO time of the latest entry; null when never cooked. */
  lastCookedAt: string | null;
}

/** How often and when a recipe was last cooked, by the viewer and their household. */
export function cookedStats(events: Pick<CookedEvent, "cookedAt">[]): CookedStats {
  const last = events.reduce<string | null>(
    (latest, { cookedAt }) => (latest === null || Date.parse(cookedAt) > Date.parse(latest) ? cookedAt : latest),
    null
  );
  return { count: events.length, lastCookedAt: last };
}

/** e.g. "24 Nov 2025, 18:30": the whole date and the time, for telling entries of one day apart. */
export function formatCookedDateTime(iso: string): string {
  return new Intl.DateTimeFormat(intlLocale(), { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
}

/** e.g. "24 Nov", with the year when it is not this one. */
export function formatCookedDate(iso: string, now: Date = new Date()): string {
  const date = new Date(iso);
  return new Intl.DateTimeFormat(intlLocale(), {
    day: "numeric",
    month: "short",
    ...(date.getFullYear() !== now.getFullYear() && { year: "numeric" }),
  }).format(date);
}
