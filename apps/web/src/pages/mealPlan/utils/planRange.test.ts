import { describe, expect, it } from "vitest";
import { canShiftBack, firstOfMonth, futureRange, isBeforeFloor, isInMonth, lastOfMonth, monthGrid, pickableDate, shiftAnchor, shiftMonth, shoppingRange, viewRange, weekDays, weekStart } from "./planRange";

describe("week math", () => {
  it("starts the week on Monday", () => {
    expect(weekStart("2026-12-16")).toBe("2026-12-14");
    expect(weekStart("2026-12-14")).toBe("2026-12-14");
    expect(weekStart("2026-12-20")).toBe("2026-12-14");
  });

  it("lists seven days across a month or year end", () => {
    expect(weekDays("2026-12-30")).toEqual(["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03"]);
  });
});

describe("month math", () => {
  it("finds the ends of the month, leap years included", () => {
    expect(firstOfMonth("2026-12-16")).toBe("2026-12-01");
    expect(lastOfMonth("2026-12-16")).toBe("2026-12-31");
    expect(lastOfMonth("2028-02-10")).toBe("2028-02-29");
  });

  it("shifts by months over the year boundary", () => {
    expect(shiftMonth("2026-12-16", 1)).toBe("2027-01-01");
    expect(shiftMonth("2026-01-31", -1)).toBe("2025-12-01");
  });

  it("builds a grid of whole weeks", () => {
    const december = monthGrid("2026-12-16");
    expect(december[0]).toBe("2026-11-30");
    expect(december.at(-1)).toBe("2027-01-03");
    expect(december).toHaveLength(35);
    expect(monthGrid("2027-02-10")).toHaveLength(28);
    expect(monthGrid("2026-08-10")).toHaveLength(42);
  });

  it("tells which month a date is in", () => {
    expect(isInMonth("2026-12-31", "2026-12-01")).toBe(true);
    expect(isInMonth("2027-01-01", "2026-12-01")).toBe(false);
  });
});

describe("view range", () => {
  it("covers the week or the grid around the anchor", () => {
    expect(viewRange("week", "2026-12-16")).toEqual({ from: "2026-12-14", to: "2026-12-20" });
    expect(viewRange("month", "2026-12-16")).toEqual({ from: "2026-11-30", to: "2027-01-03" });
  });

  it("never asks for more than the API takes", () => {
    const { from, to } = viewRange("month", "2026-08-01");
    expect((Date.parse(to) - Date.parse(from)) / 86_400_000).toBeLessThan(62);
  });

  it("moves a week or a month", () => {
    expect(shiftAnchor("week", "2026-12-16", 1)).toBe("2026-12-23");
    expect(shiftAnchor("week", "2026-12-16", -1)).toBe("2026-12-09");
    expect(shiftAnchor("month", "2026-12-16", 1)).toBe("2027-01-01");
    expect(shiftAnchor("month", "2026-12-16", -1)).toBe("2026-11-01");
  });
});

describe("futureRange", () => {
  const range = { from: "2026-12-14", to: "2026-12-20" };

  it("cuts off the past", () => {
    expect(futureRange(range, "2026-12-16")).toEqual({ from: "2026-12-16", to: "2026-12-20" });
    expect(futureRange(range, "2026-12-10")).toEqual(range);
  });

  it("is null when everything is past", () => {
    expect(futureRange(range, "2026-12-21")).toBeNull();
  });
});

describe("shoppingRange", () => {
  it("is the shown week from today on", () => {
    expect(shoppingRange("week", "2026-12-16", "2026-12-16", "2026-12-16")).toEqual({ from: "2026-12-16", to: "2026-12-20" });
    expect(shoppingRange("week", "2026-12-16", "2026-12-14", "2026-12-16")).toEqual({ from: "2026-12-14", to: "2026-12-20" });
  });

  it("is a whole week in the future, and a whole week that is already past", () => {
    expect(shoppingRange("week", "2026-12-24", "2026-12-16", "2026-12-16")).toEqual({ from: "2026-12-21", to: "2026-12-27" });
    expect(shoppingRange("week", "2026-12-02", "2026-12-16", "2026-12-16")).toEqual({ from: "2026-11-30", to: "2026-12-06" });
  });

  it("is only the selected day in the month view", () => {
    expect(shoppingRange("month", "2026-12-01", "2026-12-16", "2026-12-23")).toEqual({ from: "2026-12-23", to: "2026-12-23" });
  });
});

describe("limits while past days are hidden", () => {
  it("lets the arrow go back only while the previous week or month is not over", () => {
    expect(canShiftBack("week", "2026-12-16", null)).toBe(true);
    expect(canShiftBack("week", "2026-12-16", "2026-12-16")).toBe(false);
    expect(canShiftBack("week", "2026-12-21", "2026-12-16")).toBe(true);
    expect(canShiftBack("month", "2026-12-16", "2026-12-16")).toBe(false);
    expect(canShiftBack("month", "2027-01-01", "2026-12-16")).toBe(true);
    // The grid of the previous month reaches into this one, but its days of this month belong to this view
    expect(canShiftBack("month", "2026-12-01", "2026-11-30")).toBe(true);
    expect(canShiftBack("month", "2026-12-01", "2026-12-01")).toBe(false);
  });

  it("knows when a week or month lies wholly before the first day", () => {
    expect(isBeforeFloor("week", "2026-12-09", "2026-12-16")).toBe(true);
    expect(isBeforeFloor("week", "2026-12-16", "2026-12-16")).toBe(false);
    expect(isBeforeFloor("month", "2026-11-10", "2026-12-16")).toBe(true);
    expect(isBeforeFloor("month", "2026-12-10", null)).toBe(false);
  });

  it("moves a picked day that is before the first day", () => {
    expect(pickableDate("2026-12-03", "2026-12-16", "2026-12-16")).toBe("2026-12-16");
    expect(pickableDate("2026-12-20", "2026-12-16", "2026-12-16")).toBe("2026-12-20");
    expect(pickableDate("2026-12-03", "2026-12-16", null)).toBe("2026-12-03");
    expect(pickableDate("2026-12-03", "2027-01-01", "2026-12-16")).toBe("2027-01-01");
  });
});

describe("over the clock changes in Europe/Berlin", () => {
  it("keeps seven days in the week of each change", () => {
    expect(weekDays("2026-03-29")).toEqual(["2026-03-23", "2026-03-24", "2026-03-25", "2026-03-26", "2026-03-27", "2026-03-28", "2026-03-29"]);
    expect(weekDays("2026-10-25")).toEqual(["2026-10-19", "2026-10-20", "2026-10-21", "2026-10-22", "2026-10-23", "2026-10-24", "2026-10-25"]);
  });

  it("shifts anchors and builds month grids without losing or doubling a day", () => {
    expect(shiftAnchor("week", "2026-03-25", 1)).toBe("2026-04-01");
    expect(shiftAnchor("week", "2026-10-28", -1)).toBe("2026-10-21");
    for (const month of ["2026-03-15", "2026-10-15"]) {
      const grid = monthGrid(month);
      expect(new Set(grid).size).toBe(grid.length);
      expect(grid.length % 7).toBe(0);
    }
    expect(viewRange("month", "2026-03-29")).toEqual({ from: "2026-02-23", to: "2026-04-05" });
  });
});
