import { afterEach, describe, expect, it } from "bun:test";
import { createContext } from "../../createContext";
import { closeDatabase, openDatabase } from "../../db/connection";
import { createTestContext } from "../../test/createTestContext";
import { writeStored } from "../instance/storedValue";
import { listBackups } from "./backups";
import { backupSettingsBeforeMigrating, readBackupSettings, updateBackupSettings } from "./backupSettings";

let test: ReturnType<typeof createTestContext>;

afterEach(() => {
  test.cleanup();
});

/** Makes the database look like one from before the last migration, whose tables are all there already */
function forgetLastMigration(): void {
  test.ctx.db.$client.run("DELETE FROM __drizzle_migrations WHERE created_at = (SELECT max(created_at) FROM __drizzle_migrations)");
}

describe("backup settings", () => {
  it("come from the configuration until an admin changes them", () => {
    test = createTestContext({ RISU_STORAGE_BACKUPS_KEEP: "0", RISU_STORAGE_BACKUPS_SCHEDULED_KEEP: "3" });
    expect(readBackupSettings(test.ctx)).toEqual({ scheduled: true, schedule: { every: "day", time: "03:00" }, scheduledKeep: 3, beforeUpdate: false, updateKeep: 5 });
    updateBackupSettings(test.ctx, { beforeUpdate: true }, "admin");
    expect(readBackupSettings(test.ctx)).toMatchObject({ scheduledKeep: 3, beforeUpdate: true });
  });

  it("fall back to the configuration when the stored ones are from another version", () => {
    test = createTestContext();
    test.ctx.db.$client.run("INSERT INTO instance_settings (key, value) VALUES ('backups', '{\"weekly\":true}')");
    expect(readBackupSettings(test.ctx).scheduledKeep).toBe(7);
  });

  it("can be read from a database without tables", () => {
    test = createTestContext();
    const db = openDatabase(":memory:");
    expect(backupSettingsBeforeMigrating({ db, config: test.ctx.config }).updateKeep).toBe(5);
    closeDatabase(db);
  });

  it("decide whether the database is copied before an update", () => {
    test = createTestContext();
    // The last migration fails on a database that has it already, but the copy is made before
    const startAfterUpdate = () => {
      forgetLastMigration();
      try {
        closeDatabase(createContext(test.ctx.config, { log: test.ctx.log }).ctx.db);
      } catch {}
    };
    updateBackupSettings(test.ctx, { beforeUpdate: false }, "admin");
    startAfterUpdate();
    expect(listBackups(test.ctx)).toEqual([]);
    updateBackupSettings(test.ctx, { beforeUpdate: true }, "admin");
    // The copy names the version from before, not the one that starts
    writeStored(test.ctx, "appVersion", "0.0.9");
    startAfterUpdate();
    expect(listBackups(test.ctx)).toEqual([expect.objectContaining({ kind: "auto", version: "0.0.9" })]);
  });
});
