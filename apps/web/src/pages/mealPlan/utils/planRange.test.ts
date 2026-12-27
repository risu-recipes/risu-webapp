import { datesBetween } from "@risu/shared/calendarDate";
import { rangeFits } from "@risu/shared/mealPlan";
import { describe, expect, it } from "vitest";
import { comingDays, fillRange, listRange, loadedDays, monthRange, requestRanges, shoppingRange } from "./planRange";

// 2026-12-16 is a Wednesday
const today = "2026-12-16";

describe("listRange", () => {
  it("starts today and ends with a whole week", () => {
    expect(listRange(today, 1)).toEqual({ from: "2026-12-16", to: "2026-12-20" });
    expect(listRange(today, 2)).toEqual({ from: "2026-12-16", to: "2026-12-27" });
  });

  it("counts the running week, on a Monday and on a Sunday", () => {
    expect(listRange("2026-12-14", 2)).toEqual({ from: "2026-12-14", to: "2026-12-27" });
    expect(listRange("2026-12-20", 2)).toEqual({ from: "2026-12-20", to: "2026-12-27" });
  });

  it("keeps every day over the clock changes in Europe/Berlin", () => {
    expect(listRange("2026-03-28", 2)).toEqual({ from: "2026-03-28", to: "2026-04-05" });
    expect(listRange("2026-10-24", 2)).toEqual({ from: "2026-10-24", to: "2026-11-01" });
  });
});

describe("monthRange", () => {
  it("is the month the date is in", () => {
    expect(monthRange(today)).toEqual({ from: "2026-12-01", to: "2026-12-31" });
    expect(monthRange("2028-02-29")).toEqual({ from: "2028-02-01", to: "2028-02-29" });
  });
});

describe("fillRange", () => {
  it("is as many days as the plan fills ahead in the list, today included", () => {
    expect(fillRange("week", today, 7, today)).toEqual({ from: "2026-12-16", to: "2026-12-22" });
    expect(fillRange("week", today, 1, today)).toEqual({ from: "2026-12-16", to: "2026-12-16" });
  });

  it("is what is left of the month in the month view, a whole one later on, and nothing of one that is over", () => {
    expect(fillRange("month", today, 7, "2026-12-01")).toEqual({ from: "2026-12-16", to: "2026-12-31" });
    expect(fillRange("month", today, 7, "2027-01-10")).toEqual({ from: "2027-01-01", to: "2027-01-31" });
    expect(fillRange("month", today, 7, "2026-11-10")).toBeNull();
  });
});

describe("shoppingRange", () => {
  it("is the next seven days in the list", () => {
    expect(shoppingRange("week", today, today)).toEqual({ from: "2026-12-16", to: "2026-12-22" });
  });

  it("is the picked day in the month view, but never one that is past", () => {
    expect(shoppingRange("month", today, "2026-12-23")).toEqual({ from: "2026-12-23", to: "2026-12-23" });
    expect(shoppingRange("month", today, "2026-12-10")).toEqual({ from: "2026-12-16", to: "2026-12-22" });
  });
});

describe("requestRanges", () => {
  it("asks once for what the API takes at once", () => {
    expect(requestRanges(comingDays(today, 62))).toEqual([{ from: "2026-12-16", to: "2027-02-15" }]);
  });

  it("splits a longer range into parts that fit, without losing or doubling a day", () => {
    const range = listRange(today, 20);
    const parts = requestRanges(range);
    expect(parts).toHaveLength(3);
    expect(parts.every(rangeFits)).toBe(true);
    expect(parts.flatMap(({ from, to }) => datesBetween(from, to))).toEqual(datesBetween(range.from, range.to));
  });
});

describe("loadedDays", () => {
  const range = { from: "2026-12-16", to: "2026-12-20" };

  it("is every day of the range once it is loaded", () => {
    expect(loadedDays(range, range)).toEqual(["2026-12-16", "2026-12-17", "2026-12-18", "2026-12-19", "2026-12-20"]);
    expect(loadedDays(range, { from: "2026-12-01", to: "2026-12-31" })).toHaveLength(5);
  });

  it("is the first days while more load", () => {
    expect(loadedDays(range, { from: "2026-12-16", to: "2026-12-17" })).toEqual(["2026-12-16", "2026-12-17"]);
  });

  it("is empty when the first day is missing, so the list never starts later than it should", () => {
    expect(loadedDays(range, { from: "2026-12-18", to: "2027-01-31" })).toEqual([]);
    expect(loadedDays(range, { from: "2026-11-01", to: "2026-11-30" })).toEqual([]);
  });
});
