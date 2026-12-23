import type { NutritionProfile } from "@risu/shared/nutrition/profile";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { imperialRanges } from "./bodyUnits";
import { checkDraft, draftOf } from "./nutritionForm";

const profile: NutritionProfile = { formula: "male", birthYear: 1992, heightCm: 180, weightKg: 78, activity: "light", goal: "keep", ownKcal: null, updatedAt: "2026-12-01T00:00:00.000Z" };

describe("the daily needs form", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 11, 22));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("starts empty with keeping the weight as the goal", () => {
    const draft = draftOf(null);
    expect(draft).toMatchObject({ formula: null, activity: null, goal: "keep", useOwn: false });
    expect(Number.isNaN(draft.birthYear)).toBe(true);
    expect(checkDraft(draft, false)).toEqual({ errors: { formula: "required", birthYear: "required", height: "required", weight: "required", activity: "required" } });
  });

  it("fills in a saved profile in both unit systems and gives it back unchanged", () => {
    const draft = draftOf(profile);
    expect(draft).toMatchObject({ heightCm: 180, heightFt: 5, heightIn: 11, weightKg: 78, weightLb: 172 });
    const { updatedAt: _updatedAt, ...input } = profile;
    expect(checkDraft(draft, false)).toEqual({ input });
    expect(checkDraft(draft, true)).toEqual({ input });
  });

  it("converts feet, inches and pounds to metric, and rounds metric input", () => {
    const draft = { ...draftOf(profile), heightFt: 6, heightIn: Number.NaN, weightLb: 151 };
    expect(checkDraft(draft, true).input).toMatchObject({ heightCm: 183, weightKg: 68.5 });
    expect(checkDraft({ ...draftOf(profile), heightCm: 180.6, weightKg: 78.04 }, false).input).toMatchObject({ heightCm: 181, weightKg: 78 });
  });

  it("names values out of range per field", () => {
    expect(checkDraft({ ...draftOf(profile), birthYear: 2015, heightCm: 260, weightKg: 12 }, false)).toEqual({ errors: { birthYear: "range", height: "range", weight: "range" } });
    expect(checkDraft({ ...draftOf(profile), heightFt: 2, heightIn: 0 }, true)).toEqual({ errors: { height: "range" } });
  });

  it("needs the own number when it is switched on, and keeps the body fields that are given", () => {
    expect(checkDraft({ ...draftOf(null), useOwn: true }, false)).toEqual({ errors: { ownKcal: "required" } });
    expect(checkDraft({ ...draftOf(null), useOwn: true, ownKcal: 500 }, false)).toEqual({ errors: { ownKcal: "range" } });
    expect(checkDraft({ ...draftOf(null), useOwn: true, ownKcal: 2100, weightKg: 70 }, false).input).toMatchObject({ ownKcal: 2100, weightKg: 70, formula: null, goal: "keep" });
    expect(checkDraft({ ...draftOf(profile), ownKcal: 2100 }, false).input).toMatchObject({ ownKcal: null });
  });

  it("starts with the own number switched on for a profile that has one", () => {
    expect(draftOf({ ...profile, ownKcal: 2000 })).toMatchObject({ useOwn: true, ownKcal: 2000 });
  });
});

describe("imperialRanges", () => {
  it("gives the ranges that convert into the metric ones", () => {
    expect(imperialRanges({ min: 100, max: 250 }, { min: 30, max: 300 })).toEqual({ height: { min: { feet: 3, inches: 4 }, max: { feet: 8, inches: 2 } }, weight: { min: 67, max: 661 } });
  });
});
