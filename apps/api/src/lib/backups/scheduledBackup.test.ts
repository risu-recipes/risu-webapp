import { rmSync, utimesSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, setSystemTime } from "bun:test";
import { createTestContext } from "../../test/createTestContext";
import { pretendFreeSpace } from "../../test/diskSpace";
import { flush, restoreClock, tick, waitFor } from "../../test/timing";
import { backupDirOf, createBackup, listBackups } from "./backups";
import { updateBackupSettings } from "./backupSettings";
import { isBackupDue, makeScheduledBackup, retryAfterMs, startScheduledBackups } from "./scheduledBackup";

let test: ReturnType<typeof createTestContext>;

afterEach(() => {
  restoreClock();
  test.cleanup();
});

const kinds = () => listBackups(test.ctx).map((backup) => backup.kind);
const at = (time: string) => new Date(`${time}:00Z`);

/** Sets the file time of a backup, which is what the list and the check go by */
function age(name: string, time: Date): void {
  utimesSync(join(backupDirOf(test.ctx.config), name), time, time);
}

/** A scheduled backup that was made at `time` */
async function madeAt(time: Date): Promise<string> {
  const backup = await makeScheduledBackup(test.ctx, time);
  age(backup!.name, time);
  return backup!.name;
}

describe("isBackupDue", () => {
  it("is when there was none yet", async () => {
    test = createTestContext();
    await createBackup(test.ctx);
    expect(isBackupDue(test.ctx)).toBe(true);
  });

  it("goes by the time of the schedule, every day at 03:00 unless changed", async () => {
    test = createTestContext();
    await madeAt(at("2026-12-24T03:00"));
    expect(isBackupDue(test.ctx, at("2026-12-25T02:59"))).toBe(false);
    expect(isBackupDue(test.ctx, at("2026-12-25T03:00"))).toBe(true);
  });

  it("goes by the time zone of the server", async () => {
    test = createTestContext({ TZ: "Europe/Berlin" });
    await madeAt(at("2026-12-24T02:00"));
    expect(isBackupDue(test.ctx, at("2026-12-25T01:59"))).toBe(false);
    expect(isBackupDue(test.ctx, at("2026-12-25T02:00"))).toBe(true);
  });

  it("makes up once for the runs missed while the server was off", async () => {
    test = createTestContext();
    await madeAt(at("2026-12-20T03:00"));
    expect(isBackupDue(test.ctx, at("2026-12-24T18:00"))).toBe(true);
    await madeAt(at("2026-12-24T18:00"));
    expect(isBackupDue(test.ctx, at("2026-12-24T18:01"))).toBe(false);
    expect(isBackupDue(test.ctx, at("2026-12-25T03:00"))).toBe(true);
  });

  it("starts a changed schedule with its next run, not with one that passed", async () => {
    test = createTestContext();
    await madeAt(at("2026-12-24T03:00"));
    updateBackupSettings(test.ctx, { schedule: { every: "hours", hours: 6, time: "03:00" } }, "admin", at("2026-12-24T10:00"));
    expect(isBackupDue(test.ctx, at("2026-12-24T14:59"))).toBe(false);
    expect(isBackupDue(test.ctx, at("2026-12-24T15:00"))).toBe(true);
  });

  it("is not while it is switched off, and starts with the next run when switched on", async () => {
    test = createTestContext({ RISU_STORAGE_BACKUPS_SCHEDULED: "false" });
    expect(isBackupDue(test.ctx, at("2026-12-24T10:00"))).toBe(false);
    updateBackupSettings(test.ctx, { scheduled: true }, "admin", at("2026-12-24T10:00"));
    expect(isBackupDue(test.ctx, at("2026-12-24T10:01"))).toBe(false);
    expect(isBackupDue(test.ctx, at("2026-12-25T03:00"))).toBe(true);
  });

  it("makes none in the place of deleted ones, and looks at the files when the database does not know them", async () => {
    test = createTestContext();
    const name = await madeAt(at("2026-12-24T03:00"));
    rmSync(join(backupDirOf(test.ctx.config), name));
    expect(isBackupDue(test.ctx, at("2026-12-24T10:00"))).toBe(false);
    // As after restoring a backup from before
    age((await createBackup(test.ctx, { prefix: "scheduled" })).name, at("2026-12-25T03:00"));
    expect(isBackupDue(test.ctx, at("2026-12-25T10:00"))).toBe(false);
  });

  it("is not held off by a file from a clock that was ahead", async () => {
    test = createTestContext();
    await madeAt(at("2026-12-24T03:00"));
    age((await createBackup(test.ctx, { prefix: "scheduled" })).name, at("2030-01-01T00:00"));
    expect(isBackupDue(test.ctx, at("2026-12-25T03:00"))).toBe(true);
  });
});

describe("makeScheduledBackup", () => {
  it("keeps the newest scheduled copies and never deletes other ones", async () => {
    test = createTestContext({ RISU_STORAGE_BACKUPS_SCHEDULED_KEEP: "2" });
    await createBackup(test.ctx);
    await createBackup(test.ctx, { prefix: "pre-restore" });
    await madeAt(at("2026-12-21T03:00"));
    const second = await madeAt(at("2026-12-22T03:00"));
    const third = await madeAt(at("2026-12-23T03:00"));
    expect(third).toMatch(/^scheduled-/);
    expect(listBackups(test.ctx).filter((backup) => backup.kind === "scheduled").map((backup) => backup.name)).toEqual([third, second]);
    expect(kinds().toSorted()).toEqual(["manual", "restore", "scheduled", "scheduled"]);
  });

  it("never deletes the one it just made for a file from a clock that was ahead, which goes first instead", async () => {
    test = createTestContext({ RISU_STORAGE_BACKUPS_SCHEDULED_KEEP: "1" });
    age((await createBackup(test.ctx, { prefix: "scheduled" })).name, new Date(Date.now() + 1000 * 24 * 60 * 60 * 1000));
    const made = await makeScheduledBackup(test.ctx, new Date(Date.now() + 1000));
    expect(listBackups(test.ctx).map((backup) => backup.name)).toEqual([made!.name]);
  });

  it("deletes none while the clock is not set yet, which makes all the others look as if they came from the future", async () => {
    test = createTestContext({ RISU_STORAGE_BACKUPS_SCHEDULED_KEEP: "2" });
    const real = [await madeAt(at("2026-12-21T03:00")), await madeAt(at("2026-12-22T03:00"))];
    setSystemTime(at("1970-01-01T00:01"));
    const early = await makeScheduledBackup(test.ctx);
    age(early!.name, new Date());
    const names = () => listBackups(test.ctx).map((backup) => backup.name);
    expect(names().toSorted()).toEqual([...real, early!.name].toSorted());
    // Once it is, the one of then is the oldest
    restoreClock();
    const next = await makeScheduledBackup(test.ctx);
    expect(names()).toEqual([next!.name, real[1]!]);
  });

  it("is skipped with a warning while the disk is nearly full", async () => {
    test = createTestContext();
    const space = pretendFreeSpace(100);
    try {
      expect(await makeScheduledBackup(test.ctx)).toBeNull();
      expect(test.logs.filter((entry) => entry.level === "warn").map((entry) => entry.message)).toEqual(["Scheduled backup skipped: not enough free space"]);
    } finally {
      space.mockRestore();
    }
    expect(kinds()).toEqual([]);
  });

  it("deletes the copies it replaces first when only that makes room", async () => {
    test = createTestContext({ RISU_STORAGE_BACKUPS_SCHEDULED_KEEP: "2" });
    await madeAt(at("2026-12-21T03:00"));
    await madeAt(at("2026-12-22T03:00"));
    // One backup takes less than a megabyte here: there is room for it once one of the two old ones is gone
    const space = pretendFreeSpace(() => 202.5 - kinds().length);
    try {
      expect(await makeScheduledBackup(test.ctx)).not.toBeNull();
    } finally {
      space.mockRestore();
    }
    expect(kinds()).toEqual(["scheduled", "scheduled"]);
  });
});

describe("startScheduledBackups", () => {
  it("makes the first one right at startup and stops when asked", async () => {
    test = createTestContext();
    const stop = startScheduledBackups(test.ctx, 1);
    await waitFor(() => kinds().length > 0);
    await flush();
    stop();
    expect(kinds()).toEqual(["scheduled"]);
  });

  it("does nothing while it is switched off, and follows the setting without a restart", async () => {
    test = createTestContext({ RISU_STORAGE_BACKUPS_SCHEDULED: "false" });
    const stop = startScheduledBackups(test.ctx, 1);
    await flush();
    expect(kinds()).toEqual([]);
    updateBackupSettings(test.ctx, { scheduled: true }, "admin", at("2026-12-01T03:00"));
    await waitFor(() => kinds().length > 0);
    stop();
  });

  it("waits before it tries again after there was no room", async () => {
    test = createTestContext();
    setSystemTime(at("2026-12-24T10:00"));
    const warnings = () => test.logs.filter((entry) => entry.level === "warn").length;
    const space = pretendFreeSpace(100);
    const stop = startScheduledBackups(test.ctx, 1);
    try {
      await waitFor(() => warnings() === 1);
      await Bun.sleep(20);
      expect(warnings()).toBe(1);
      tick(retryAfterMs);
      await waitFor(() => warnings() === 2);
      // A clock that was years ahead and is right again does not hold it off for years
      setSystemTime(at("2020-01-01T10:00"));
      await waitFor(() => warnings() === 3);
    } finally {
      stop();
      space.mockRestore();
    }
  });
});
