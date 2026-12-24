import { describe, expect, it } from "bun:test";
import { baseName, folderOf, isJunkEntry } from "./entryPaths";

describe("zip paths", () => {
  it("split names and folders and know the junk a Mac adds", () => {
    expect([baseName("a/b/c.json"), folderOf("a/b/c.json"), folderOf("c.json")]).toEqual(["c.json", "a/b/", ""]);
    expect(["__MACOSX/a/b.json", "a/.DS_Store", "a/b.json"].map(isJunkEntry)).toEqual([true, true, false]);
  });
});
