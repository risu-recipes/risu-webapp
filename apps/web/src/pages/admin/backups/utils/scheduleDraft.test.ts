import type { BackupSchedule } from "@risu/shared/backupSchedule";
import { describe, expect, it } from "vitest";
import { draftOf, scheduleOf } from "./scheduleDraft";

describe("schedule draft", () => {
  it.each<BackupSchedule>([
    { every: "hours", hours: 4, time: "01:00" },
    { every: "day", time: "03:00" },
    { every: "week", weekdays: [1, 4], time: "03:00" },
    { every: "month", day: 31, time: "03:00" },
  ])("gives back %j", (schedule) => {
    expect(scheduleOf(draftOf(schedule))).toEqual(schedule);
  });

  it("keeps the time over a change of the kind and has something to start from", () => {
    const draft = { ...draftOf({ every: "day", time: "04:30" }), every: "week" as const };
    expect(scheduleOf(draft)).toEqual({ every: "week", weekdays: [1], time: "04:30" });
  });

  it("is no schedule without a time or a weekday", () => {
    expect(scheduleOf({ ...draftOf({ every: "day", time: "03:00" }), time: "" })).toBeNull();
    expect(scheduleOf(draftOf({ every: "week", weekdays: [], time: "03:00" }))).toBeNull();
  });

  it("orders the weekdays, which come in the order they were tapped", () => {
    expect(scheduleOf(draftOf({ every: "week", weekdays: [5, 2], time: "03:00" }))).toMatchObject({ weekdays: [2, 5] });
  });
});
