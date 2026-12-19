import { addDays, dateInZone, datesBetween, isoWeekday } from "@risu/shared/calendarDate";

export const planViews = ["week", "month"] as const;
export type PlanView = (typeof planViews)[number];

export interface DateRange {
  from: string;
  to: string;
}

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

/** The days a view shows around the anchor date; what the API is asked for */
export function viewRange(view: PlanView, anchor: string): DateRange {
  const days = view === "week" ? weekDays(anchor) : monthGrid(anchor);
  return { from: days[0], to: days[days.length - 1] };
}

/** The anchor one week or month further (or back, with -1) */
export function shiftAnchor(view: PlanView, anchor: string, step: 1 | -1): string {
  return view === "week" ? addDays(anchor, 7 * step) : shiftMonth(anchor, step);
}

/** The last day the week or month around the anchor shows */
function viewEnd(view: PlanView, anchor: string): string {
  return view === "week" ? addDays(weekStart(anchor), 6) : lastOfMonth(anchor);
}

/**
 * Whether the arrow back may go to the previous week or month. `floor` is the first day the plan shows (today while
 * past days are hidden), or null when there is no limit.
 */
export function canShiftBack(view: PlanView, anchor: string, floor: string | null): boolean {
  return floor === null || viewEnd(view, shiftAnchor(view, anchor, -1)) >= floor;
}

/** Whether the week or month around the anchor lies wholly before `floor` */
export function isBeforeFloor(view: PlanView, anchor: string, floor: string | null): boolean {
  return floor !== null && viewEnd(view, anchor) < floor;
}

/** The day of the month view's list: the picked one, moved to `floor` (or the month's first day) when it is before it */
export function pickableDate(date: string, anchor: string, floor: string | null): string {
  if (floor === null || date >= floor) return date;
  return isInMonth(floor, anchor) ? floor : anchor;
}

/** The part of the range from today on, where filling makes sense; null when it is all in the past */
export function futureRange(range: DateRange, today: string): DateRange | null {
  const from = range.from < today ? today : range.from;
  return from > range.to ? null : { from, to: range.to };
}

/** The days "add to shopping list" starts with: the shown week from today on (all of it when it is past), or the selected day of the month view */
export function shoppingRange(view: PlanView, anchor: string, today: string, selectedDate: string): DateRange {
  if (view === "month") return { from: selectedDate, to: selectedDate };
  const week = viewRange("week", anchor);
  return futureRange(week, today) ?? week;
}

/** The date on this device, for the first load; the plan's own zone decides "today" once it is known */
export function deviceToday(): string {
  return dateInZone(new Date(), new Intl.DateTimeFormat().resolvedOptions().timeZone);
}
