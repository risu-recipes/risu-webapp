import { backupKindOf, backupSettingsPatchSchema, backupSettingsSchema } from "./backup";

describe("backupKindOf", () => {
  it("knows manual and automatic backup names", () => {
    expect(backupKindOf("backup-2026-12-16T21-40-00-000Z.db")).toBe("manual");
    expect(backupKindOf("pre-migration-2026-12-02T08-15-00-000Z-v4.db")).toBe("auto");
    expect(backupKindOf("scheduled-2026-12-16T03-00-00-000Z.db")).toBe("scheduled");
    expect(backupKindOf("pre-restore-2026-12-16T03-00-00-000Z.db")).toBe("restore");
  });

  it.each(["risu.db", "backup-.db", "../backup-x.db", "backup-../x.db", "backup-a/b.db", "backup-a\\b.db", "backup-x.db.tmp", "backup-x.sqlite", "", "BACKUP-x.db", "scheduled-.db", "scheduled-x.db.tmp"])(
    "rejects %j",
    (name) => {
      expect(backupKindOf(name)).toBeNull();
    }
  );
});

describe("backupSettingsSchema", () => {
  const settings = { scheduled: true, schedule: { every: "day", time: "03:00" }, scheduledKeep: 7, beforeUpdate: true, updateKeep: 5 };

  it.each([
    { every: "hours", hours: 6, time: "03:00" },
    { every: "day", time: "23:59" },
    { every: "week", weekdays: [1, 4], time: "00:00" },
    { every: "month", day: 31, time: "03:00" },
  ])("takes the schedule %j", (schedule) => {
    expect(backupSettingsSchema.parse({ ...settings, schedule })).toEqual({ ...settings, schedule });
  });

  it.each([
    { every: "hours", hours: 5, time: "03:00" },
    { every: "day", time: "24:00" },
    { every: "day", time: "3:00" },
    { every: "week", weekdays: [], time: "03:00" },
    { every: "week", weekdays: [1, 1], time: "03:00" },
    { every: "week", weekdays: [8], time: "03:00" },
    { every: "month", day: 32, time: "03:00" },
    { every: "year", time: "03:00" },
  ])("refuses the schedule %j", (schedule) => {
    expect(backupSettingsSchema.safeParse({ ...settings, schedule }).success).toBe(false);
  });

  it("keeps at least one of each", () => {
    expect(backupSettingsSchema.safeParse({ ...settings, scheduledKeep: 0 }).success).toBe(false);
    expect(backupSettingsSchema.safeParse({ ...settings, updateKeep: 0 }).success).toBe(false);
  });

  it("takes a part of the settings as a change, but not nothing", () => {
    expect(backupSettingsPatchSchema.parse({ scheduled: false })).toEqual({ scheduled: false });
    expect(backupSettingsPatchSchema.safeParse({}).success).toBe(false);
  });
});
