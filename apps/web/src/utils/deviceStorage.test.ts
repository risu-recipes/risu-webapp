import { afterEach, describe, expect, it, vi } from "vitest";
import { readJson, readRecord, readText, removeStored, storedKeys, writeJson, writeText } from "./deviceStorage";

describe("deviceStorage", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    sessionStorage.clear();
  });

  it("reads back what was written, on the device or for the tab only", () => {
    expect(writeText("risu.a", "x")).toBe(true);
    expect(writeJson("risu.b", { count: 2 }, "session")).toBe(true);
    expect(readText("risu.a")).toBe("x");
    expect(readJson("risu.b", "session")).toEqual({ count: 2 });
    expect(readJson("risu.b")).toBeNull();
    removeStored("risu.a");
    expect(readText("risu.a")).toBeNull();
  });

  it("takes broken JSON and another shape as nothing stored", () => {
    writeText("risu.a", "{not json");
    expect(readJson("risu.a")).toBeNull();
    for (const text of ["{not json", "[1]", "null", "3"]) {
      writeText("risu.a", text);
      expect(readRecord("risu.a")).toEqual({});
    }
    writeJson("risu.a", { r1: 1 });
    expect(readRecord<number>("risu.a")).toEqual({ r1: 1 });
  });

  it("lists the keys that start alike", () => {
    writeText("risu.draft:1", "");
    writeText("risu.draft:2", "");
    writeText("risu.other", "");
    expect(storedKeys("risu.draft:").sort()).toEqual(["risu.draft:1", "risu.draft:2"]);
  });

  it("does not throw when the storage is full", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    expect(writeText("risu.a", "x")).toBe(false);
    expect(writeJson("risu.a", {}, "session")).toBe(false);
  });

  it("holds nothing when the browser blocks the storage", () => {
    vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
      throw new DOMException("blocked", "SecurityError");
    });
    expect(readText("risu.a")).toBeNull();
    expect(readRecord("risu.a")).toEqual({});
    expect(writeText("risu.a", "x")).toBe(false);
    expect(storedKeys("risu.")).toEqual([]);
    expect(() => removeStored("risu.a")).not.toThrow();
  });
});
