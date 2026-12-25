import { backupKindOf } from "@risu/shared/backup";
import { describe, expect, it } from "bun:test";
import { backupFileName, versionInName } from "./fileName";

const at = new Date("2026-12-25T03:00:00Z");

describe("backupFileName", () => {
  it("holds the time, the schema and the version", () => {
    expect(backupFileName("backup", at, { version: "1.2.0" })).toBe("backup-2026-12-25T03-00-00-000Z_1.2.0.db");
    expect(backupFileName("pre-migration", at, { schema: 42, version: "1.2.0-rc.1" })).toBe("pre-migration-2026-12-25T03-00-00-000Z-v42_1.2.0-rc.1.db");
    expect(backupFileName("pre-migration", at, { schema: 42, version: null })).toBe("pre-migration-2026-12-25T03-00-00-000Z-v42.db");
  });

  it.each([["1.2.0", "1.2.0"], ["1.2.0+build/7", "1.2.0-build-7"], ["../../etc", ".-.-etc"], ["1.", "1"], ["my_branch", "my_branch"], ["x".repeat(200), "x".repeat(40)]])(
    "makes a name that is still a backup of %j",
    (version, inName) => {
      const name = backupFileName("pre-migration", at, { schema: 1000, version });
      expect(backupKindOf(name)).toBe("auto");
      expect(versionInName(name)).toBe(inName);
    }
  );
});

describe("versionInName", () => {
  it("is null for a name without one", () => {
    expect(versionInName("backup-2026-12-25T03-00-00-000Z.db")).toBeNull();
  });
});
