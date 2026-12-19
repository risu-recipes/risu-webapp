import { backupKindOf } from "./backup";

describe("backupKindOf", () => {
  it("knows manual and automatic backup names", () => {
    expect(backupKindOf("backup-2026-12-16T21-40-00-000Z.db")).toBe("manual");
    expect(backupKindOf("pre-migration-2026-12-02T08-15-00-000Z-v4.db")).toBe("auto");
    expect(backupKindOf("daily-2026-12-16T03-00-00-000Z.db")).toBe("daily");
  });

  it.each(["risu.db", "backup-.db", "../backup-x.db", "backup-../x.db", "backup-a/b.db", "backup-a\\b.db", "backup-x.db.tmp", "backup-x.sqlite", "", "BACKUP-x.db", "daily-.db", "daily-x.db.tmp"])(
    "rejects %j",
    (name) => {
      expect(backupKindOf(name)).toBeNull();
    }
  );
});
