import { backupKindOf } from "./backup";

describe("backupKindOf", () => {
  it("knows manual and automatic backup names", () => {
    expect(backupKindOf("backup-2026-12-16T21-40-00-000Z.db")).toBe("manual");
    expect(backupKindOf("pre-migration-2026-12-02T08-15-00-000Z-v4.db")).toBe("auto");
  });

  it.each(["risu.db", "backup-.db", "../backup-x.db", "backup-../x.db", "backup-a/b.db", "backup-a\\b.db", "backup-x.db.tmp", "backup-x.sqlite", "", "BACKUP-x.db"])(
    "rejects %j",
    (name) => {
      expect(backupKindOf(name)).toBeNull();
    }
  );
});
