import type { BackupSchedule } from "./backupSchedule";
import { backupReach, backupTimes, lastBackupRun, nextBackupRun } from "./backupSchedule";

const berlin = "Europe/Berlin";
const next = (schedule: BackupSchedule, now: string, zone = berlin) => nextBackupRun(schedule, new Date(now), zone)?.toISOString();
const last = (schedule: BackupSchedule, now: string, zone = berlin) => lastBackupRun(schedule, new Date(now), zone)?.toISOString();

const daily: BackupSchedule = { every: "day", time: "03:00" };
const mondayAndThursday: BackupSchedule = { every: "week", weekdays: [4, 1], time: "03:00" };

describe("backupTimes", () => {
  it("spreads the hours over the day from the time it starts at", () => {
    expect(backupTimes({ every: "hours", hours: 6, time: "03:15" })).toEqual(["03:15", "09:15", "15:15", "21:15"]);
    expect(backupTimes({ every: "hours", hours: 12, time: "22:00" })).toEqual(["10:00", "22:00"]);
    expect(backupTimes({ every: "hours", hours: 2, time: "01:00" })).toHaveLength(12);
  });

  it("is one time for the others", () => {
    expect(backupTimes(daily)).toEqual(["03:00"]);
  });
});

describe("nextBackupRun", () => {
  it("is today or tomorrow for a daily one, in the server's time zone", () => {
    expect(next(daily, "2026-12-24T01:59:00Z")).toBe("2026-12-24T02:00:00.000Z");
    expect(next(daily, "2026-12-24T02:00:00Z")).toBe("2026-12-25T02:00:00.000Z");
    expect(next(daily, "2026-12-24T02:00:00Z", "UTC")).toBe("2026-12-24T03:00:00.000Z");
  });

  it("goes over midnight for the hours", () => {
    const schedule: BackupSchedule = { every: "hours", hours: 6, time: "03:00" };
    expect(next(schedule, "2026-12-24T19:00:00Z")).toBe("2026-12-24T20:00:00.000Z");
    expect(next(schedule, "2026-12-24T20:00:00Z")).toBe("2026-12-25T02:00:00.000Z");
  });

  it("takes the next of the weekdays", () => {
    // The 24th of December 2026 is a Thursday
    expect(next(mondayAndThursday, "2026-12-24T10:00:00Z")).toBe("2026-12-28T02:00:00.000Z");
    expect(next(mondayAndThursday, "2026-12-28T10:00:00Z")).toBe("2026-12-31T02:00:00.000Z");
  });

  it("has none for a week without days", () => {
    expect(next({ every: "week", weekdays: [], time: "03:00" }, "2026-12-24T10:00:00Z")).toBeUndefined();
  });

  it("takes the last day of a month that is too short", () => {
    const schedule: BackupSchedule = { every: "month", day: 31, time: "03:00" };
    expect(next(schedule, "2027-01-31T10:00:00Z")).toBe("2027-02-28T02:00:00.000Z");
    expect(next(schedule, "2027-02-28T10:00:00Z")).toBe("2027-03-31T01:00:00.000Z");
    expect(next({ every: "month", day: 1, time: "03:00" }, "2026-12-24T10:00:00Z")).toBe("2027-01-01T02:00:00.000Z");
  });

  it("runs once on the days the clocks change", () => {
    const schedule: BackupSchedule = { every: "day", time: "02:30" };
    // Skipped on the 28th of March 2027: an hour later on the clock
    expect(next(schedule, "2027-03-27T12:00:00Z")).toBe("2027-03-28T01:30:00.000Z");
    expect(next(schedule, "2027-03-28T01:30:00Z")).toBe("2027-03-29T00:30:00.000Z");
    // Twice on the 31st of October 2027
    const run = next(schedule, "2027-10-30T12:00:00Z")!;
    expect(next(schedule, run)).toBe("2027-11-01T01:30:00.000Z");
  });
});

describe("lastBackupRun", () => {
  it("is the run that was due up to now", () => {
    expect(last(daily, "2026-12-24T02:00:00Z")).toBe("2026-12-24T02:00:00.000Z");
    expect(last(daily, "2026-12-24T01:59:00Z")).toBe("2026-12-23T02:00:00.000Z");
    expect(last(mondayAndThursday, "2026-12-27T10:00:00Z")).toBe("2026-12-24T02:00:00.000Z");
    expect(last({ every: "hours", hours: 8, time: "07:00" }, "2026-12-24T05:00:00Z")).toBe("2026-12-23T22:00:00.000Z");
    expect(last({ every: "month", day: 31, time: "03:00" }, "2027-03-30T10:00:00Z")).toBe("2027-02-28T02:00:00.000Z");
  });
});

describe("backupReach", () => {
  it.each<[BackupSchedule, number, ReturnType<typeof backupReach>]>([
    [{ every: "hours", hours: 2, time: "03:00" }, 7, { unit: "hours", count: 14 }],
    [{ every: "hours", hours: 6, time: "03:00" }, 14, { unit: "days", count: 3 }],
    [daily, 7, { unit: "days", count: 7 }],
    [{ every: "week", weekdays: [1], time: "03:00" }, 7, { unit: "weeks", count: 7 }],
    [mondayAndThursday, 4, { unit: "weeks", count: 2 }],
    [mondayAndThursday, 7, { unit: "days", count: 24 }],
    [{ every: "month", day: 1, time: "03:00" }, 6, { unit: "months", count: 6 }],
  ])("%j with %i kept", (schedule, keep, reach) => {
    expect(backupReach(schedule, keep)).toEqual(reach);
  });
});
