import type { CookingHistoryEntry } from "@risu/shared/recipe";
import { addDays } from "@risu/shared/calendarDate";
import { localDay } from "../../../utils/recipeUtils/cookedHidden";
import { firstOfMonth, shiftMonth } from "../../mealPlan/utils/planRange";

export const historyViews = ["list", "calendar"] as const;
export type HistoryView = (typeof historyViews)[number];

/** The most meals a calendar day shows as dots; the label still carries the full count */
export const maxDots = 3;

const monthPattern = /^\d{4}-(?:0[1-9]|1[0-2])$/;

/** The shown month ("2026-12") from the address; this month for a missing, malformed or future one */
export function monthFromParam(param: string | null, today: string): string {
  const current = today.slice(0, 7);
  return param !== null && monthPattern.test(param) && param <= current ? param : current;
}

/** The API range of a month, as the device's time zone draws it: from the first instant included, to the next month's not */
export function monthRange(month: string): { from: string; to: string } {
  const [year, number] = month.split("-").map(Number);
  return { from: new Date(year, number - 1, 1).toISOString(), to: new Date(year, number, 1).toISOString() };
}

/** "2026-12-01" for "2026-12" */
export const monthAnchor = (month: string) => `${month}-01`;

/** The month one step on, as "2026-11" */
export const shiftMonthKey = (month: string, step: number) => shiftMonth(monthAnchor(month), step).slice(0, 7);

export interface DayGroup {
  /** The local calendar day, "2026-12-19" */
  day: string;
  entries: CookingHistoryEntry[];
}

/** Entries by the device's local day, newest day first and newest entry first within a day */
export function groupByDay(entries: CookingHistoryEntry[]): DayGroup[] {
  const sorted = entries.toSorted((a, b) => Date.parse(b.cookedAt) - Date.parse(a.cookedAt));
  const groups: DayGroup[] = [];
  for (const entry of sorted) {
    const day = localDay(new Date(entry.cookedAt));
    const last = groups.at(-1);
    if (last?.day === day) last.entries.push(entry);
    else groups.push({ day, entries: [entry] });
  }
  return groups;
}

/** How many meals each day has, by local day */
export function countsByDay(groups: DayGroup[]): Map<string, number> {
  return new Map(groups.map((group) => [group.day, group.entries.length]));
}

export type DayName = { kind: "today" } | { kind: "yesterday" } | { kind: "date"; day: string };

export function dayName(day: string, today: string): DayName {
  if (day === today) return { kind: "today" };
  if (day === addDays(today, -1)) return { kind: "yesterday" };
  return { kind: "date", day };
}

/** The day the calendar lists first: the picked one while it is in the month and not ahead of today, else today, else the last day with cooking, else the first of the month */
export function selectedDay(picked: string | null, month: string, today: string, groups: DayGroup[]): string {
  const usable = (day: string) => day.slice(0, 7) === month && day <= today;
  if (picked !== null && usable(picked)) return picked;
  if (usable(today)) return today;
  return groups.find((group) => usable(group.day))?.day ?? firstOfMonth(monthAnchor(month));
}
