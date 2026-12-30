/** Calendar dates as `YYYY-MM-DD` strings: no time, no zone, so "the 3rd" is the same everywhere */
export const calendarDatePattern = /^\d{4}-\d{2}-\d{2}$/;

/** For time spans; count dates with `addDays`, as DST changes day length */
export const dayMs = 24 * 60 * 60 * 1000;

export function daysFrom(now: Date, days: number): Date {
  return new Date(now.getTime() + days * dayMs);
}

export function isCalendarDate(value: string): boolean {
  if (!calendarDatePattern.test(value)) {
    return false;
  }
  const parsed = toUtc(value);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function toUtc(date: string): Date {
  return new Date(`${date}T00:00:00Z`);
}

const formatters = new Map<string, Intl.DateTimeFormat>();
/** Above the number of real zones; the cache resets so made-up spellings cannot fill memory */
const maxFormatters = 1000;

/** Cached per zone: creating one is slow and lists format a date per row */
function formatterFor(timeZone: string): Intl.DateTimeFormat {
  let formatter = formatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
    if (formatters.size >= maxFormatters) {
      formatters.clear();
    }
    formatters.set(timeZone, formatter);
  }
  return formatter;
}

export function clockInZone(instant: Date, timeZone: string): { date: string; time: string } {
  const parts = formatterFor(timeZone).formatToParts(instant);
  const part = (type: string) => parts.find((entry) => entry.type === type)?.value ?? "";
  return { date: `${part("year")}-${part("month")}-${part("day")}`, time: `${part("hour")}:${part("minute")}` };
}

export function dateInZone(instant: Date, timeZone: string): string {
  return clockInZone(instant, timeZone).date;
}

/** Like `2026-12-16T18:30:00+01:00`, to the minute */
export function isoInZone(instant: Date, timeZone: string): string {
  const { date, time } = clockInZone(instant, timeZone);
  // The clock leaves out the seconds, so the difference is up to a minute too small
  const minutes = Math.ceil((Date.parse(`${date}T${time}:00Z`) - instant.getTime()) / 60_000);
  const part = (value: number) => String(value).padStart(2, "0");
  return `${date}T${time}:00${minutes < 0 ? "-" : "+"}${part(Math.floor(Math.abs(minutes) / 60))}:${part(Math.abs(minutes) % 60)}`;
}

/** A DST-skipped time moves later (02:30 to 03:30); a doubled one always resolves the same way */
export function instantInZone(date: string, time: string, timeZone: string): Date {
  const asUtc = new Date(`${date}T${time}:00Z`).getTime();
  const offsetAt = (instant: number) => {
    const clock = clockInZone(new Date(instant), timeZone);
    return new Date(`${clock.date}T${clock.time}:00Z`).getTime() - instant;
  };
  const guess = asUtc - offsetAt(asUtc);
  const instant = asUtc - offsetAt(guess);
  // Neither shows a skipped time: one is before the gap, the other after it
  return new Date(instant + offsetAt(instant) === asUtc ? instant : Math.max(guess, instant));
}

export function addDays(date: string, days: number): string {
  return new Date(toUtc(date).getTime() + days * dayMs).toISOString().slice(0, 10);
}

/** Negative when `to` is earlier */
export function daysBetween(from: string, to: string): number {
  return Math.round((toUtc(to).getTime() - toUtc(from).getTime()) / dayMs);
}

/** 1 for Monday to 7 for Sunday */
export function isoWeekday(date: string): number {
  return ((toUtc(date).getUTCDay() + 6) % 7) + 1;
}

/** Inclusive; empty when `to` is before `from` */
export function datesBetween(from: string, to: string): string[] {
  const count = daysBetween(from, to) + 1;
  return Array.from({ length: Math.max(0, count) }, (_, index) => addDays(from, index));
}
