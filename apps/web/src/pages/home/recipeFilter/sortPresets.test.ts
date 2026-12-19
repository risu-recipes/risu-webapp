import { describe, expect, it } from "vitest";
import { findSortPreset, SORT_PRESETS } from "./sortPresets";

describe("findSortPreset", () => {
  it("finds every preset by its own sort", () => {
    for (const preset of SORT_PRESETS) {
      expect(findSortPreset(preset.sort)).toBe(preset);
    }
  });

  it("requires both type and direction to match", () => {
    expect(findSortPreset({ type: "title", direction: false })).toBeUndefined();
    expect(findSortPreset({ type: "difficulty", direction: true })).toBeUndefined();
  });
});
