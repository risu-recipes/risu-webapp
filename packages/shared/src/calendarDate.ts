/** Calendar dates as `YYYY-MM-DD` strings: no time, no zone, so "the 3rd" is the same everywhere */
export const calendarDatePattern = /^\d{4}-\d{2}-\d{2}$/;

/** The milliseconds of a day, for spans of time; to count in dates use `addDays`, as daylight saving makes days longer or shorter */
export const dayMs = 24 * 60 * 60 * 1000;

/** The moment `days` times 24 hours after `now` (before it when negative), for when something ends */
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
/** More than the runtime has zones. The cache starts over beyond it, so made-up spellings cannot fill the memory */
const maxFormatters = 1000;

/** One formatter per zone: making one takes far longer than using it, and lists ask for a date per row */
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

/** What the calendar and the clocks (`HH:MM`) in `timeZone` show at `instant` */
export function clockInZone(instant: Date, timeZone: string): { date: string; time: string } {
  const parts = formatterFor(timeZone).formatToParts(instant);
  const part = (type: string) => parts.find((entry) => entry.type === type)?.value ?? "";
  return { date: `${part("year")}-${part("month")}-${part("day")}`, time: `${part("hour")}:${part("minute")}` };
}

/** The calendar date it is in `timeZone` at `instant` */
export function dateInZone(instant: Date, timeZone: string): string {
  return clockInZone(instant, timeZone).date;
}

/**
 * The moment the clocks in `timeZone` show `time` (`HH:MM`) on `date`. A time that daylight saving skips is as much
 * later (02:30 becomes 03:30); of one that comes twice it is always the same one of the two.
 */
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

/** Whole days from `from` to `to`; negative when `to` is earlier */
export function daysBetween(from: string, to: string): number {
  return Math.round((toUtc(to).getTime() - toUtc(from).getTime()) / dayMs);
}

/** 1 for Monday to 7 for Sunday */
export function isoWeekday(date: string): number {
  return ((toUtc(date).getUTCDay() + 6) % 7) + 1;
}

/** Every date from `from` to `to`, both included; empty when `to` is before `from` */
export function datesBetween(from: string, to: string): string[] {
  const count = daysBetween(from, to) + 1;
  return Array.from({ length: Math.max(0, count) }, (_, index) => addDays(from, index));
}
