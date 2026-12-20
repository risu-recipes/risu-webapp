import type { CookingHistoryEntry } from "@risu/shared/recipe";
import { describe, expect, it } from "vitest";
import { countsByDay, dayName, groupByDay, monthFromParam, monthRange, selectedDay, shiftMonthKey } from "./cookingDays";

const entry = (id: string, cookedAt: Date): CookingHistoryEntry => ({ id, cookedAt: cookedAt.toISOString(), cook: { userId: "u", name: "Ada", username: "ada", own: true }, recipe: {} as CookingHistoryEntry["recipe"] });
// Local times, so the tests hold in any zone
const at = (day: number, hour: number) => new Date(2026, 11, day, hour, 0);

describe("month from the address", () => {
  it("takes a past or the current month and falls back to this month otherwise", () => {
    expect(monthFromParam("2026-11", "2026-12-20")).toBe("2026-11");
    expect(monthFromParam("2026-12", "2026-12-20")).toBe("2026-12");
    expect(monthFromParam("2027-01", "2026-12-20")).toBe("2026-12");
    expect(monthFromParam("2026-13", "2026-12-20")).toBe("2026-12");
    expect(monthFromParam("soon", "2026-12-20")).toBe("2026-12");
    expect(monthFromParam(null, "2026-12-20")).toBe("2026-12");
  });

  it("steps over year ends", () => {
    expect(shiftMonthKey("2026-01", -1)).toBe("2025-12");
    expect(shiftMonthKey("2026-12", 1)).toBe("2027-01");
  });
});

describe("month range", () => {
  it("runs from the first of the month to the first of the next, in the device zone", () => {
    const { from, to } = monthRange("2026-12");
    expect(new Date(from).getTime()).toBe(new Date(2026, 11, 1).getTime());
    expect(new Date(to).getTime()).toBe(new Date(2027, 0, 1).getTime());
  });
});

describe("grouping by day", () => {
  it("groups by local day, newest first", () => {
    const groups = groupByDay([entry("a", at(18, 9)), entry("b", at(19, 8)), entry("c", at(19, 20)), entry("d", at(2, 12))]);
    expect(groups.map((group) => [group.day, group.entries.map((item) => item.id)])).toEqual([
      ["2026-12-19", ["c", "b"]],
      ["2026-12-18", ["a"]],
      ["2026-12-02", ["d"]],
    ]);
    expect(countsByDay(groups).get("2026-12-19")).toBe(2);
  });

  it("is empty without entries", () => {
    expect(groupByDay([])).toEqual([]);
  });

  it("names today, yesterday and other days", () => {
    expect(dayName("2026-12-20", "2026-12-20")).toEqual({ kind: "today" });
    expect(dayName("2026-12-19", "2026-12-20")).toEqual({ kind: "yesterday" });
    expect(dayName("2026-11-30", "2026-12-01")).toEqual({ kind: "yesterday" });
    expect(dayName("2026-12-18", "2026-12-20")).toEqual({ kind: "date", day: "2026-12-18" });
  });
});

describe("selected day of the calendar", () => {
  const groups = groupByDay([entry("a", at(18, 9)), entry("b", at(5, 9))]);

  it("prefers the picked day, while it is in the month and not in the future", () => {
    expect(selectedDay("2026-12-05", "2026-12", "2026-12-20", groups)).toBe("2026-12-05");
    expect(selectedDay("2026-12-25", "2026-12", "2026-12-20", groups)).toBe("2026-12-20");
    expect(selectedDay("2026-11-05", "2026-12", "2026-12-20", groups)).toBe("2026-12-20");
  });

  it("takes today in the current month, else the last day with cooking", () => {
    expect(selectedDay(null, "2026-12", "2026-12-20", groups)).toBe("2026-12-20");
    expect(selectedDay(null, "2026-12", "2027-01-10", groups)).toBe("2026-12-18");
  });

  it("falls back to the first of the month when nothing was cooked", () => {
    expect(selectedDay(null, "2026-10", "2026-12-20", [])).toBe("2026-10-01");
  });
});
