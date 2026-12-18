import { describe, expect, it } from "vitest";
import { RecipeSortTypes } from "../../../utils/recipeUtils/sortUtils";
import { findSortPreset, SORT_PRESETS } from "./sortPresets";

describe("findSortPreset", () => {
  it("finds every preset by its own sort", () => {
    for (const preset of SORT_PRESETS) {
      expect(findSortPreset(preset.sort)).toBe(preset);
    }
  });

  it("requires both type and direction to match", () => {
    expect(findSortPreset({ type: RecipeSortTypes.title, direction: false })).toBeUndefined();
    expect(findSortPreset({ type: RecipeSortTypes.difficulty, direction: true })).toBeUndefined();
  });
});
