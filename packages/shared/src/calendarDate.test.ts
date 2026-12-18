import { addDays, dateInZone, datesBetween, daysBetween, isCalendarDate, isoWeekday } from "./calendarDate";

describe("calendar dates", () => {
  it("validates real dates only", () => {
    expect(isCalendarDate("2026-02-28")).toBe(true);
    expect(isCalendarDate("2026-02-30")).toBe(false);
    expect(isCalendarDate("2026-2-3")).toBe(false);
    expect(isCalendarDate("tomorrow")).toBe(false);
  });

  it("adds days across month and year ends", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(addDays("2024-02-28", 1)).toBe("2024-02-29");
  });

  it("counts days and lists ranges", () => {
    expect(daysBetween("2026-12-30", "2027-01-02")).toBe(3);
    expect(daysBetween("2026-01-02", "2026-01-01")).toBe(-1);
    expect(datesBetween("2026-01-30", "2026-02-02")).toEqual(["2026-01-30", "2026-01-31", "2026-02-01", "2026-02-02"]);
    expect(datesBetween("2026-01-02", "2026-01-01")).toEqual([]);
  });

  it("numbers weekdays from Monday", () => {
    expect(isoWeekday("2026-12-14")).toBe(1);
    expect(isoWeekday("2026-12-20")).toBe(7);
  });

  it("tells the date in a time zone", () => {
    const instant = new Date("2026-12-16T23:30:00Z");
    expect(dateInZone(instant, "UTC")).toBe("2026-12-16");
    expect(dateInZone(instant, "Europe/Berlin")).toBe("2026-12-17");
    expect(dateInZone(instant, "America/Los_Angeles")).toBe("2026-12-16");
  });
});
