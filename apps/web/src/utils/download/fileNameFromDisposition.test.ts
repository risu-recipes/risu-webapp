import { describe, expect, it } from "vitest";
import { fileNameFromDisposition } from "./fileNameFromDisposition";

describe("fileNameFromDisposition", () => {
  it("reads a quoted name", () => {
    expect(fileNameFromDisposition("attachment; filename=\"recipes-export-2026-12-16.json\"", "x.json")).toBe("recipes-export-2026-12-16.json");
  });

  it("reads an unquoted name", () => {
    expect(fileNameFromDisposition("attachment; filename=backup-1.db", "x.db")).toBe("backup-1.db");
  });

  it("falls back without a header or a name", () => {
    expect(fileNameFromDisposition(null, "x.json")).toBe("x.json");
    expect(fileNameFromDisposition("attachment", "x.json")).toBe("x.json");
  });
});
