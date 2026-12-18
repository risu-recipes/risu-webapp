import { intlLocale } from "../../../i18n/i18n";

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

/** "15 – 21 Dec", or "28 Dec – 3 Jan" when the range spans two months */
export function rangeLabel(from: string, to: string): string {
  const spansMonths = from.slice(0, 7) !== to.slice(0, 7);
  return `${format(from, spansMonths ? { day: "numeric", month: "short" } : { day: "numeric" })} – ${format(to, { day: "numeric", month: "short" })}`;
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
