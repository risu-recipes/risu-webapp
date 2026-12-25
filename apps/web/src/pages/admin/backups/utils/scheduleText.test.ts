import type { BackupSchedule } from "@risu/shared/backupSchedule";
import { afterEach, describe, expect, it } from "vitest";
import { i18n } from "@/i18n/i18n";
import { browserTimeZone } from "@/utils/timeZones/timeZones";
import { nextRunText, otherZone, reachText, scheduleSentence, scheduleValue } from "./scheduleText";

const hours: BackupSchedule = { every: "hours", hours: 6, time: "03:00" };
const day: BackupSchedule = { every: "day", time: "03:00" };
const week: BackupSchedule = { every: "week", weekdays: [1, 4], time: "03:00" };
const everyDay: BackupSchedule = { every: "week", weekdays: [1, 2, 3, 4, 5, 6, 7], time: "03:00" };
const month: BackupSchedule = { every: "month", day: 1, time: "03:00" };

afterEach(() => i18n.changeLanguage("en"));

describe("the schedule in words", () => {
  it("is short for the row", () => {
    expect([hours, day, week, everyDay, month].map(scheduleValue)).toEqual(["Every 6 hours", "Daily at 03:00", "Mon and Thu, 03:00", "Daily at 03:00", "Monthly on day 1"]);
    // The names of more days do not fit
    expect(scheduleValue({ every: "week", weekdays: [1, 3, 5], time: "03:00" })).toBe("3 days, 03:00");
  });

  it("is a sentence in the sheet", async () => {
    expect([hours, day, week, everyDay, month].map(scheduleSentence)).toEqual([
      "Every day at 03:00, 09:00, 15:00 and 21:00",
      "Every day at 03:00",
      "Every Monday and Thursday at 03:00",
      "Every day at 03:00",
      "On day 1 of every month at 03:00",
    ]);
    await i18n.changeLanguage("de");
    expect(scheduleSentence(week)).toBe("Jeden Montag und Donnerstag um 03:00");
    expect(scheduleSentence(month)).toBe("Am 1. jedes Monats um 03:00");
  });
});

describe("nextRunText", () => {
  // 20:30 on Thursday the 24th in Berlin
  const now = new Date("2026-12-24T19:30:00Z");

  it("says today, tomorrow or the day, by the clock of the server", () => {
    expect(nextRunText(hours, "Europe/Berlin", now)).toBe("Next: today, 21:00");
    expect(nextRunText(day, "Europe/Berlin", now)).toBe("Next: tomorrow, 03:00");
    expect(nextRunText(day, "Pacific/Auckland", now)).toBe("Next: tomorrow, 03:00");
    expect(nextRunText(week, "Europe/Berlin", now)).toMatch(/^Next: Mon,? 28 Dec, 03:00$/);
  });
});

describe("a time zone", () => {
  it("is left out with its times when this browser does not know it", () => {
    expect(nextRunText(day, "Mars/Olympus")).toBe("");
  });

  it("is named when its clocks show another time than here", () => {
    const now = new Date("2026-12-24T19:30:00Z");
    const here = browserTimeZone();
    expect(otherZone(here, "en", now)).toBe("");
    expect(otherZone(here === "Asia/Tokyo" ? "UTC" : "Asia/Tokyo", "en", now)).toBe(here === "Asia/Tokyo" ? "UTC" : "Tokyo (GMT+9)");
  });
});

describe("reachText", () => {
  it("says how far back the kept ones go", () => {
    expect(reachText({ every: "hours", hours: 2, time: "03:00" }, 7)).toBe("About 14 hours back");
    expect(reachText(day, 1)).toBe("About 1 day back");
    expect(reachText(month, 6)).toBe("About 6 months back");
  });
});
