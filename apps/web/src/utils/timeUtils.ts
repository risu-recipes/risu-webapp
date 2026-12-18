import { i18n, intlLocale } from "../i18n/i18n";

export function daysSinceEpoch(date: Date): number {
  return Math.floor(date.getTime() / 1000 / 60 / 60 / 24);
}

export function isWeekday(date: Date): boolean {
  const day = date.getDay();
  return day !== 0 && day !== 6;
}

/** Returns [today, today+1, ..., today+6] (7 days starting from the given date). */
export function getCurrentWeekDates(date: Date = new Date()): Date[] {
  const start = new Date(date);
  start.setHours(0, 0, 0, 0);
  const days: Date[] = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    days.push(d);
  }
  return days;
}

export function isSameLocalDay(a: Date, b: Date): boolean {
  return a.toDateString() === b.toDateString();
}

/** Full weekday name, e.g. "Monday". */
export function formatWeekday(date: Date): string {
  return date.toLocaleDateString(intlLocale(), { weekday: "long" });
}

/** Day of the month, optionally with the short month, e.g. "14 Dec" or "14". */
export function formatShortDate(date: Date, withMonth = true): string {
  return date.toLocaleDateString(intlLocale(), {
    day: "numeric",
    ...(withMonth && { month: "short" }),
  });
}

/** "14 – 20 Dec", or "28 Dec – 3 Jan" when the week spans two months. */
export function formatWeekRange(weekDates: Date[]): string {
  const first = weekDates[0];
  const last = weekDates[weekDates.length - 1];
  const spansMonths = first.getMonth() !== last.getMonth();
  return `${formatShortDate(first, spansMonths)} – ${formatShortDate(last)}`;
}

/** Short time since `date`, e.g. "5 mins". */
export function elapsedTimeString(date: Date, now: Date = new Date()): string {
  const diff = now.getTime() - date.getTime();

  const seconds = Math.floor(diff / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  const weeks = Math.floor(days / 7);
  const months = Math.floor(days / 30);
  const years = Math.floor(days / 365);

  if (years > 0) return i18n.t("elapsed.years", { count: years });
  if (months > 0) return i18n.t("elapsed.months", { count: months });
  if (weeks > 0) return i18n.t("elapsed.weeks", { count: weeks });
  if (days > 0) return i18n.t("elapsed.days", { count: days });
  if (hours > 0) return i18n.t("elapsed.hours", { count: hours });
  if (minutes > 0) return i18n.t("elapsed.minutes", { count: minutes });
  return i18n.t("elapsed.seconds", { count: seconds });
}
