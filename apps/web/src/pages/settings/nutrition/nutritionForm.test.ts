import type { NutritionProfile } from "@risu/shared/nutrition/profile";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { imperialRanges } from "@/utils/nutrition/bodyUnits";
import { checkDraft, draftOf } from "./nutritionForm";

const profile: NutritionProfile = { formula: "male", birthYear: 1992, heightCm: 180, weightKg: 78, activity: "light", goalPercent: 0, ownKcal: null, updatedAt: "2026-12-01T00:00:00.000Z" };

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
    expect(draft).toMatchObject({ mode: "details", formula: null, activity: null, goalPercent: 0 });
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

  it("keeps the goal step of a saved profile", () => {
    const draft = draftOf({ ...profile, goalPercent: -20 });
    expect(draft.goalPercent).toBe(-20);
    expect(checkDraft(draft, false).input).toMatchObject({ goalPercent: -20 });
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

  it("needs the own number in its way, and gives it alone without the details", () => {
    expect(checkDraft({ ...draftOf(null), mode: "own" }, false)).toEqual({ errors: { ownKcal: "required" } });
    expect(checkDraft({ ...draftOf(null), mode: "own", ownKcal: 500 }, false)).toEqual({ errors: { ownKcal: "range" } });
    // The details typed before switching stay in the form but are not sent
    expect(checkDraft({ ...draftOf(profile), mode: "own", ownKcal: 2100, goalPercent: -10 }, false)).toEqual({
      input: { formula: null, birthYear: null, heightCm: null, weightKg: null, activity: null, goalPercent: null, ownKcal: 2100 },
    });
  });

  it("leaves an own number typed before out of the details", () => {
    expect(checkDraft({ ...draftOf(profile), ownKcal: 2100 }, false).input).toMatchObject({ ownKcal: null, formula: "male", goalPercent: 0 });
    // Missing details count even with an own number typed in the other way
    expect(checkDraft({ ...draftOf(null), ownKcal: 2100 }, false).errors).toMatchObject({ formula: "required" });
  });

  it("starts with the own number for a profile that has one, the goal in the middle", () => {
    expect(draftOf({ ...profile, formula: null, birthYear: null, heightCm: null, weightKg: null, activity: null, goalPercent: null, ownKcal: 2000 })).toMatchObject({ mode: "own", ownKcal: 2000, goalPercent: 0 });
  });
});

describe("imperialRanges", () => {
  it("gives the ranges that convert into the metric ones", () => {
    expect(imperialRanges({ min: 100, max: 250 }, { min: 30, max: 300 })).toEqual({ height: { min: { feet: 3, inches: 4 }, max: { feet: 8, inches: 2 } }, weight: { min: 67, max: 661 } });
  });
});
