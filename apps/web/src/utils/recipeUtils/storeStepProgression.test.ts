import { beforeEach, describe, expect, it } from "vitest";
import {
  defaultRecipeProgress,
  getRecipeStepProgress,
  setRecipeStepProgress,
} from "./storeStepProgression";

const KEY = "risu.stepProgress";

describe("step progression storage", () => {
  beforeEach(() => localStorage.clear());

  it("returns the default for an unknown recipe", () => {
    expect(getRecipeStepProgress("r1")).toEqual(defaultRecipeProgress);
  });

  it("reads back what was written", () => {
    const progress = { current: 2, done: [0, 1], amountMultiplier: 1.5 };
    setRecipeStepProgress("r1", progress);
    expect(getRecipeStepProgress("r1")).toEqual(progress);
  });

  it("keeps the progress of each recipe apart", () => {
    setRecipeStepProgress("r1", { current: 1, done: [0], amountMultiplier: 2 });
    setRecipeStepProgress("r2", { current: 3, done: [], amountMultiplier: 1 });
    expect(getRecipeStepProgress("r1").current).toBe(1);
    expect(getRecipeStepProgress("r2").current).toBe(3);
  });

  it("falls back to the default when the stored JSON is corrupt", () => {
    localStorage.setItem(KEY, "{not json");
    expect(getRecipeStepProgress("r1")).toEqual(defaultRecipeProgress);
  });

  it("recovers from corrupt JSON on the next write", () => {
    localStorage.setItem(KEY, "{not json");
    setRecipeStepProgress("r1", { current: 1, done: [], amountMultiplier: 1 });
    expect(getRecipeStepProgress("r1").current).toBe(1);
  });

  it("ignores stored entries without a done list", () => {
    localStorage.setItem(KEY, JSON.stringify({ r1: { current: 4 } }));
    expect(getRecipeStepProgress("r1")).toEqual(defaultRecipeProgress);
  });

  it("fills missing fields of an older entry with defaults", () => {
    localStorage.setItem(KEY, JSON.stringify({ r1: { current: 4, done: [1] } }));
    expect(getRecipeStepProgress("r1")).toEqual({ current: 4, done: [1], amountMultiplier: 1 });
  });
});
