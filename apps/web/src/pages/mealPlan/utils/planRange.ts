import type { MealPlanView } from "@risu/shared/mealPlan";
import type { PlanView } from "@risu/shared/user";
import { addDays, datesBetween } from "@risu/shared/calendarDate";
import { maxRangeDays, rangeFits } from "@risu/shared/mealPlan";
import { firstOfMonth, lastOfMonth, weekStart } from "@/utils/dates/calendar";

export interface DateRange {
  from: string;
  to: string;
}

/** The days of the list: from today to the Sunday of the last of `weeks` weeks, the running one included */
export function listRange(today: string, weeks: number): DateRange {
  return { from: today, to: addDays(weekStart(today), 7 * weeks - 1) };
}

export function monthRange(date: string): DateRange {
  return { from: firstOfMonth(date), to: lastOfMonth(date) };
}

/** Today and the days after it, `days` in all */
export function comingDays(today: string, days: number): DateRange {
  return { from: today, to: addDays(today, days - 1) };
}

/** The days "Fill" fills: as many as the plan fills ahead, or what is left of the month; null for a month that is over */
export function fillRange(view: PlanView, today: string, fillDays: number, shownMonth: string): DateRange | null {
  if (view === "week") return comingDays(today, fillDays);
  const { from, to } = monthRange(shownMonth);
  return to < today ? null : { from: from < today ? today : from, to };
}

/** The days "Add to shopping list" starts with: the next seven, or the picked day of the month unless it is past */
export function shoppingRange(view: PlanView, today: string, selectedDate: string): DateRange {
  return view === "month" && selectedDate >= today ? { from: selectedDate, to: selectedDate } : comingDays(today, 7);
}

/** The range in parts that are each short enough for one request */
export function requestRanges({ from, to }: DateRange): DateRange[] {
  if (rangeFits({ from, to })) return [{ from, to }];
  return [comingDays(from, maxRangeDays), ...requestRanges({ from: addDays(from, maxRangeDays), to })];
}

/** The days of `range`, from its first one on, whose meals are loaded; the others are still on their way */
export function loadedDays(range: DateRange, view: Pick<MealPlanView, "from" | "to">): string[] {
  if (view.from > range.from || view.to < range.from) return [];
  return datesBetween(range.from, view.to < range.to ? view.to : range.to);
}
