import { utimesSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "bun:test";
import { createTestContext } from "../../test/createTestContext";
import { pretendFreeSpace } from "../../test/diskSpace";
import { flush, waitFor } from "../../test/timing";
import { backupDirOf, createBackup, listBackups, runDailyBackup, startDailyBackup } from "./backups";

let test: ReturnType<typeof createTestContext>;

afterEach(() => {
  test.cleanup();
});

const hour = 60 * 60 * 1000;
const day = 24 * hour;
const kinds = () => listBackups(test.ctx).map((backup) => backup.kind);

/** Sets the file time of a backup, which is what the list and the daily check go by */
function age(name: string, at: Date): void {
  utimesSync(join(backupDirOf(test.ctx.config), name), at, at);
}

describe("runDailyBackup", () => {
  it("makes a daily copy when there is none", async () => {
    test = createTestContext();
    const backup = await runDailyBackup(test.ctx);
    expect(backup?.kind).toBe("daily");
    expect(backup?.name).toMatch(/^daily-/);
    expect(kinds()).toEqual(["daily"]);
  });

  it("does nothing while the newest daily copy is younger than a day", async () => {
    test = createTestContext();
    const first = await runDailyBackup(test.ctx);
    age(first!.name, new Date(Date.now() - 23 * hour));
    expect(await runDailyBackup(test.ctx)).toBeNull();
    expect(kinds()).toEqual(["daily"]);
  });

  it("makes the next one after a day", async () => {
    test = createTestContext();
    const first = await runDailyBackup(test.ctx, new Date(Date.now() - 2 * day));
    age(first!.name, new Date(Date.now() - 25 * hour));
    expect(await runDailyBackup(test.ctx)).not.toBeNull();
    expect(kinds()).toEqual(["daily", "daily"]);
  });

  it("is not held off by a manual backup", async () => {
    test = createTestContext();
    await createBackup(test.ctx);
    expect(await runDailyBackup(test.ctx)).not.toBeNull();
    expect(kinds().toSorted()).toEqual(["daily", "manual"]);
  });

  it("keeps the newest daily copies and never deletes manual or pre-migration ones", async () => {
    test = createTestContext({ RISU_STORAGE_BACKUPS_DAILY_KEEP: "2" });
    await createBackup(test.ctx);
    const old: string[] = [];
    for (const daysAgo of [5, 4, 3]) {
      const at = new Date(Date.now() - daysAgo * day);
      const made = await createBackup(test.ctx, { now: at, prefix: "daily" });
      age(made.name, at);
      old.push(made.name);
    }
    const fresh = await runDailyBackup(test.ctx);
    const daily = listBackups(test.ctx).filter((backup) => backup.kind === "daily").map((backup) => backup.name);
    expect(daily).toEqual([fresh!.name, old[2]!]);
    expect(kinds().filter((kind) => kind === "manual")).toHaveLength(1);
  });

  it("is skipped with a warning while the disk is nearly full", async () => {
    test = createTestContext();
    const space = pretendFreeSpace(100);
    try {
      expect(await runDailyBackup(test.ctx)).toBeNull();
      expect(test.logs.filter((entry) => entry.level === "warn").map((entry) => entry.message)).toEqual(["Daily backup skipped: not enough free space"]);
    } finally {
      space.mockRestore();
    }
    expect(kinds()).toEqual([]);
  });

  it("deletes the copies it replaces first when only that makes room", async () => {
    test = createTestContext({ RISU_STORAGE_BACKUPS_DAILY_KEEP: "2" });
    for (const daysAgo of [3, 2]) {
      const at = new Date(Date.now() - daysAgo * day);
      age((await createBackup(test.ctx, { now: at, prefix: "daily" })).name, at);
    }
    // One backup takes less than a megabyte here: there is room for it once one of the two old ones is gone
    const space = pretendFreeSpace(() => 202.5 - kinds().length);
    try {
      expect(await runDailyBackup(test.ctx)).not.toBeNull();
    } finally {
      space.mockRestore();
    }
    expect(kinds()).toEqual(["daily", "daily"]);
  });
});

describe("startDailyBackup", () => {
  it("backs up right at startup and stops when asked", async () => {
    test = createTestContext();
    const stop = startDailyBackup(test.ctx, 3_600_000);
    await waitFor(() => kinds().length > 0);
    stop();
    expect(kinds()).toEqual(["daily"]);
  });

  it("does nothing when storage.backups.daily is off", async () => {
    test = createTestContext({ RISU_STORAGE_BACKUPS_DAILY: "false" });
    const stop = startDailyBackup(test.ctx, 3_600_000);
    await flush();
    stop();
    expect(kinds()).toEqual([]);
  });
});
