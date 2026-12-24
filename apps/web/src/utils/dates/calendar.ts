import { addDays, datesBetween, isoWeekday } from "@risu/shared/calendarDate";

// Weeks and months of calendar dates ("2026-12-19"), which carry no time and no zone

/** The Monday of the week the date is in */
export function weekStart(date: string): string {
  return addDays(date, 1 - isoWeekday(date));
}

export function weekDays(date: string): string[] {
  const start = weekStart(date);
  return datesBetween(start, addDays(start, 6));
}

export function firstOfMonth(date: string): string {
  return `${date.slice(0, 7)}-01`;
}

/** The first day of the month `step` months after (or before, when negative) the date's month */
export function shiftMonth(date: string, step: number): string {
  const [year, month] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1 + step, 1)).toISOString().slice(0, 10);
}

export function lastOfMonth(date: string): string {
  return addDays(shiftMonth(date, 1), -1);
}

/** Whole weeks, Monday to Sunday, that cover the month: the 35 or 42 days a month view shows */
export function monthGrid(date: string): string[] {
  return datesBetween(weekStart(firstOfMonth(date)), addDays(weekStart(lastOfMonth(date)), 6));
}

export function isInMonth(date: string, anchor: string): boolean {
  return date.slice(0, 7) === anchor.slice(0, 7);
}
