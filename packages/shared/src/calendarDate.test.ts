import { addDays, clockInZone, dateInZone, datesBetween, daysBetween, daysFrom, instantInZone, isCalendarDate, isoInZone, isoWeekday } from "./calendarDate";

describe("calendar dates", () => {
  it("counts days from a moment, also back", () => {
    const now = new Date("2026-12-31T10:00:00Z");
    expect(daysFrom(now, 7).toISOString()).toBe("2027-01-07T10:00:00.000Z");
    expect(daysFrom(now, -1).toISOString()).toBe("2026-12-30T10:00:00.000Z");
  });

  it("writes a moment as a zone's clock shows it", () => {
    const instant = new Date("2026-12-31T23:30:20Z");
    expect(isoInZone(instant, "Europe/Berlin")).toBe("2027-01-01T00:30:00+01:00");
    expect(isoInZone(instant, "America/St_Johns")).toBe("2026-12-31T20:00:00-03:30");
    expect(isoInZone(instant, "UTC")).toBe("2026-12-31T23:30:00+00:00");
  });

  it("keeps the offset of a zone late in a minute", () => {
    const instant = new Date("2026-12-31T23:30:59.999Z");
    expect(isoInZone(instant, "Europe/Berlin")).toBe("2027-01-01T00:30:00+01:00");
    expect(isoInZone(instant, "America/St_Johns")).toBe("2026-12-31T20:00:00-03:30");
    expect(isoInZone(instant, "UTC")).toBe("2026-12-31T23:30:00+00:00");
  });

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

  it("keeps a formatter per zone, but not for more zones than there are", () => {
    const instant = new Date("2026-12-16T23:30:00Z");
    const made = vi.spyOn(Intl, "DateTimeFormat");
    try {
      dateInZone(instant, "Pacific/Chatham");
      dateInZone(instant, "Pacific/Chatham");
      expect(made).toHaveBeenCalledTimes(1);
      // The runtime reads every minute as an offset zone: 1,200 made-up zones must not stay for good
      for (let minutes = 0; minutes < 1200; minutes += 1) {
        dateInZone(instant, `+${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`);
      }
      made.mockClear();
      expect(dateInZone(instant, "Pacific/Chatham")).toBe("2026-12-17");
      expect(made).toHaveBeenCalledTimes(1);
    } finally {
      made.mockRestore();
    }
  });

  it("tells the date right at the clock changes in Europe/Berlin", () => {
    // Spring forward at 01:00 UTC on 2026-03-29: the day has 23 hours and ends at 22:00 UTC
    expect(dateInZone(new Date("2026-03-28T22:59:00Z"), "Europe/Berlin")).toBe("2026-03-28");
    expect(dateInZone(new Date("2026-03-28T23:00:00Z"), "Europe/Berlin")).toBe("2026-03-29");
    expect(dateInZone(new Date("2026-03-29T21:59:00Z"), "Europe/Berlin")).toBe("2026-03-29");
    expect(dateInZone(new Date("2026-03-29T22:00:00Z"), "Europe/Berlin")).toBe("2026-03-30");
    // Back at 01:00 UTC on 2026-10-25: the day has 25 hours and ends at 23:00 UTC
    expect(dateInZone(new Date("2026-10-24T21:59:00Z"), "Europe/Berlin")).toBe("2026-10-24");
    expect(dateInZone(new Date("2026-10-24T22:00:00Z"), "Europe/Berlin")).toBe("2026-10-25");
    expect(dateInZone(new Date("2026-10-25T22:59:00Z"), "Europe/Berlin")).toBe("2026-10-25");
    expect(dateInZone(new Date("2026-10-25T23:00:00Z"), "Europe/Berlin")).toBe("2026-10-26");
  });

  it("counts whole days over the clock changes", () => {
    expect(addDays("2026-03-28", 2)).toBe("2026-03-30");
    expect(addDays("2026-10-24", 2)).toBe("2026-10-26");
    expect(daysBetween("2026-03-28", "2026-03-30")).toBe(2);
    expect(daysBetween("2026-10-24", "2026-10-26")).toBe(2);
    expect(datesBetween("2026-10-24", "2026-10-26")).toEqual(["2026-10-24", "2026-10-25", "2026-10-26"]);
    expect(isoWeekday("2026-03-29")).toBe(7);
    expect(isoWeekday("2026-10-25")).toBe(7);
  });
});

describe("instantInZone", () => {
  it("is the moment the clocks there show the time", () => {
    expect(instantInZone("2026-12-24", "03:00", "Europe/Berlin").toISOString()).toBe("2026-12-24T02:00:00.000Z");
    expect(instantInZone("2026-07-24", "03:00", "Europe/Berlin").toISOString()).toBe("2026-07-24T01:00:00.000Z");
    expect(instantInZone("2026-12-24", "03:00", "Pacific/Auckland").toISOString()).toBe("2026-12-23T14:00:00.000Z");
    expect(instantInZone("2026-12-24", "00:00", "America/New_York").toISOString()).toBe("2026-12-24T05:00:00.000Z");
    expect(instantInZone("2026-12-24", "12:00", "Asia/Kolkata").toISOString()).toBe("2026-12-24T06:30:00.000Z");
  });

  it("moves a time that daylight saving skips to later, east and west of UTC and at midnight", () => {
    expect(instantInZone("2027-03-28", "02:30", "Europe/Berlin").toISOString()).toBe("2027-03-28T01:30:00.000Z");
    expect(instantInZone("2027-03-14", "02:30", "America/New_York").toISOString()).toBe("2027-03-14T07:30:00.000Z");
    expect(clockInZone(instantInZone("2027-09-05", "00:30", "America/Santiago"), "America/Santiago")).toEqual({ date: "2027-09-05", time: "01:30" });
  });

  it("is one of the two when a time comes twice", () => {
    expect(clockInZone(instantInZone("2026-10-25", "02:30", "Europe/Berlin"), "Europe/Berlin")).toEqual({ date: "2026-10-25", time: "02:30" });
    expect(clockInZone(instantInZone("2026-11-01", "01:30", "America/New_York"), "America/New_York")).toEqual({ date: "2026-11-01", time: "01:30" });
  });
});
