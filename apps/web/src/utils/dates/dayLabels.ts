import { intlLocale } from "@/i18n/i18n";

// Calendar dates carry no zone, so they are shown as the same UTC day in every zone
const format = (date: string, options: Intl.DateTimeFormatOptions) => new Date(`${date}T00:00:00Z`).toLocaleDateString(intlLocale(), { timeZone: "UTC", ...options });

/** "Mon 15" */
export function dayLabel(date: string): string {
  return format(date, { weekday: "short", day: "numeric" });
}

/** "Tue 16 Dec" */
export function fullDayLabel(date: string): string {
  return format(date, { weekday: "short", day: "numeric", month: "short" });
}

/** "15 – 21 Dec" ("15.–21. Dez." in German), or "28 Dec – 3 Jan" when the range spans two months */
export function rangeLabel(from: string, to: string): string {
  const options: Intl.DateTimeFormatOptions = { timeZone: "UTC", day: "numeric", month: "short" };
  // Across a new year formatRange would add both years, which is too long for the header
  if (from.slice(0, 4) !== to.slice(0, 4)) return `${format(from, options)} – ${format(to, options)}`;
  return new Intl.DateTimeFormat(intlLocale(), options).formatRange(new Date(`${from}T00:00:00Z`), new Date(`${to}T00:00:00Z`));
}

/** "December", with the year when it is not the one of `today` */
export function monthLabel(date: string, today: string): string {
  const sameYear = date.slice(0, 4) === today.slice(0, 4);
  return format(date, sameYear ? { month: "long" } : { month: "long", year: "numeric" });
}

/** "Mon" for the column heads of the month view */
export function weekdayShort(date: string): string {
  return format(date, { weekday: "short" });
}

// The 14th of December 2026 is a Monday
const dateOfWeekday = (weekday: number) => `2026-12-${13 + weekday}`;

/** "Mon" for 1 (Monday) to "Sun" for 7 */
export function weekdayName(weekday: number): string {
  return weekdayShort(dateOfWeekday(weekday));
}

/** "Monday" for 1 to "Sunday" for 7 */
export function weekdayLongName(weekday: number): string {
  return format(dateOfWeekday(weekday), { weekday: "long" });
}
