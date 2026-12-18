import { describe, expect, it } from "vitest";
import {
  daysSinceEpoch,
  elapsedTimeString,
  formatShortDate,
  formatWeekday,
  formatWeekRange,
  getCurrentWeekDates,
  isSameLocalDay,
  isWeekday,
} from "./timeUtils";

describe("elapsedTimeString", () => {
  const now = new Date(2026, 5, 15, 12, 0, 0);
  const ago = (ms: number) => elapsedTimeString(new Date(now.getTime() - ms), now);
  const SEC = 1000;
  const MIN = 60 * SEC;
  const HOUR = 60 * MIN;
  const DAY = 24 * HOUR;

  it("uses seconds below a minute", () => {
    expect(ago(0)).toBe("0 secs");
    expect(ago(SEC)).toBe("1 sec");
    expect(ago(59 * SEC)).toBe("59 secs");
  });

  it("switches units at the boundaries and pluralizes", () => {
    expect(ago(MIN)).toBe("1 min");
    expect(ago(2 * MIN)).toBe("2 mins");
    expect(ago(HOUR)).toBe("1 hr");
    expect(ago(23 * HOUR)).toBe("23 hrs");
    expect(ago(DAY)).toBe("1 day");
    expect(ago(6 * DAY)).toBe("6 days");
    expect(ago(7 * DAY)).toBe("1 wk");
    expect(ago(29 * DAY)).toBe("4 wks");
    expect(ago(30 * DAY)).toBe("1 mo");
    expect(ago(364 * DAY)).toBe("12 mos");
    expect(ago(365 * DAY)).toBe("1 yr");
    expect(ago(800 * DAY)).toBe("2 yrs");
  });

  it("defaults now to the current time", () => {
    expect(elapsedTimeString(new Date(Date.now() - 2 * HOUR))).toBe("2 hrs");
  });
});

describe("getCurrentWeekDates", () => {
  it("returns seven consecutive days starting at midnight of the given day", () => {
    const week = getCurrentWeekDates(new Date(2026, 5, 15, 17, 45));
    expect(week).toHaveLength(7);
    expect(week[0]).toEqual(new Date(2026, 5, 15));
    expect(week[6]).toEqual(new Date(2026, 5, 21));
  });

  it("crosses month and year ends", () => {
    const week = getCurrentWeekDates(new Date(2026, 11, 29));
    expect(week.map((d) => d.getDate())).toEqual([29, 30, 31, 1, 2, 3, 4]);
    expect(week[6].getFullYear()).toBe(2027);
  });

  it("does not mutate the given date", () => {
    const date = new Date(2026, 5, 15, 17, 45);
    getCurrentWeekDates(date);
    expect(date).toEqual(new Date(2026, 5, 15, 17, 45));
  });
});

describe("isWeekday", () => {
  it("is false on Saturday and Sunday only", () => {
    // 2026-06-15 is a Monday
    const days = Array.from({ length: 7 }, (_, i) => isWeekday(new Date(2026, 5, 15 + i)));
    expect(days).toEqual([true, true, true, true, true, false, false]);
  });
});

describe("daysSinceEpoch", () => {
  it("is zero at the epoch and floors within a day", () => {
    expect(daysSinceEpoch(new Date(0))).toBe(0);
    expect(daysSinceEpoch(new Date(24 * 60 * 60 * 1000 - 1))).toBe(0);
    expect(daysSinceEpoch(new Date(24 * 60 * 60 * 1000))).toBe(1);
  });

  it("floors dates before the epoch downwards", () => {
    expect(daysSinceEpoch(new Date(-1))).toBe(-1);
  });
});

describe("isSameLocalDay", () => {
  it("ignores the time of day", () => {
    expect(isSameLocalDay(new Date(2026, 5, 15, 0, 0), new Date(2026, 5, 15, 23, 59))).toBe(true);
  });

  it("tells neighbouring days and the same day in another year apart", () => {
    expect(isSameLocalDay(new Date(2026, 5, 15, 23, 59), new Date(2026, 5, 16, 0, 0))).toBe(false);
    expect(isSameLocalDay(new Date(2026, 5, 15), new Date(2025, 5, 15))).toBe(false);
  });
});

describe("date labels", () => {
  it("formats the weekday and the short date", () => {
    const date = new Date(2026, 5, 15);
    expect(formatWeekday(date)).toBe("Monday");
    expect(formatShortDate(date)).toBe("15 Jun");
    expect(formatShortDate(date, false)).toBe("15");
  });
});

describe("formatWeekRange", () => {
  it("shows the month once when the week stays inside one month", () => {
    expect(formatWeekRange(getCurrentWeekDates(new Date(2026, 5, 8)))).toBe("8 – 14 Jun");
  });

  it("shows both months when the week spans two", () => {
    expect(formatWeekRange(getCurrentWeekDates(new Date(2026, 5, 29)))).toBe("29 Jun – 5 Jul");
  });
});
