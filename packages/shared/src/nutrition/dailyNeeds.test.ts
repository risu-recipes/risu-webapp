import type { NutritionProfileInput } from "./profile";
import { dailyNeeds, referenceDay, referenceNeeds } from "./dailyNeeds";

const profile = (patch: Partial<NutritionProfileInput> = {}): NutritionProfileInput => ({
  formula: "male",
  birthYear: 1992,
  heightCm: 180,
  weightKg: 78,
  activity: "light",
  goal: "keep",
  ownKcal: null,
  ...patch,
});

describe("dailyNeeds", () => {
  it("works out resting energy with Mifflin-St Jeor, times activity and goal", () => {
    // 10 × 78 + 6.25 × 180 − 5 × 34 + 5 = 1740; × 1.375 = 2392.5
    expect(dailyNeeds(profile(), 2026)).toEqual({
      restingKcal: 1740,
      activityFactor: 1.375,
      goalFactor: 1,
      kcal: 2390,
      targets: { protein: 62, carbs: 311, sugar: 108, fat: 84, saturatedFat: 24, fibre: 30, salt: 6 },
    });
  });

  it("uses the female constant and the middle of the two for average", () => {
    // 10 × 60 + 6.25 × 165 − 5 × 40 = 1431.25, − 161 (female) or − 78 (average)
    expect(dailyNeeds(profile({ formula: "female", birthYear: 1986, heightCm: 165, weightKg: 60 }), 2026).restingKcal).toBe(1270);
    expect(dailyNeeds(profile({ formula: "average", birthYear: 1986, heightCm: 165, weightKg: 60 }), 2026).restingKcal).toBe(1350);
  });

  it.each([
    ["sitting", 1.2, 2090],
    ["light", 1.375, 2390],
    ["active", 1.55, 2700],
    ["very", 1.725, 3000],
  ] as const)("multiplies by the activity %s (× %d)", (activity, factor, kcal) => {
    const needs = dailyNeeds(profile({ activity }), 2026);
    expect(needs.activityFactor).toBe(factor);
    expect(needs.kcal).toBe(kcal);
  });

  it("takes 10% off to lose a little and adds 10% to gain a little", () => {
    expect(dailyNeeds(profile({ goal: "lose" }), 2026)).toMatchObject({ goalFactor: 0.9, kcal: 2150 });
    expect(dailyNeeds(profile({ goal: "gain" }), 2026)).toMatchObject({ goalFactor: 1.1, kcal: 2630 });
  });

  it("counts the age from the year", () => {
    expect(dailyNeeds(profile(), 2036).restingKcal).toBe(1690);
  });

  it("puts the own number in place of the whole calculation", () => {
    expect(dailyNeeds(profile({ ownKcal: 2500 }), 2026)).toEqual({
      restingKcal: null,
      activityFactor: null,
      goalFactor: null,
      kcal: 2500,
      targets: { protein: 62, carbs: 325, sugar: 113, fat: 88, saturatedFat: 25, fibre: 30, salt: 6 },
    });
  });

  it("scales the reference protein with an own number and no weight", () => {
    const needs = dailyNeeds({ formula: null, birthYear: null, heightCm: null, weightKg: null, activity: null, goal: null, ownKcal: 1600 }, 2026);
    expect(needs.targets).toEqual({ protein: 40, carbs: 208, sugar: 72, fat: 56, saturatedFat: 16, fibre: 30, salt: 6 });
  });

  it("refuses a profile without an own number and without its body", () => {
    expect(() => dailyNeeds(profile({ heightCm: null }), 2026)).toThrow();
  });
});

describe("referenceDay", () => {
  it("is the EU 2,000 kcal day", () => {
    expect(referenceDay).toEqual({ kcal: 2000, protein: 50, carbs: 260, sugar: 90, fat: 70, saturatedFat: 20, fibre: 30, salt: 6 });
    expect(referenceNeeds).toEqual({ restingKcal: null, activityFactor: null, goalFactor: null, kcal: 2000, targets: { protein: 50, carbs: 260, sugar: 90, fat: 70, saturatedFat: 20, fibre: 30, salt: 6 } });
  });
});
