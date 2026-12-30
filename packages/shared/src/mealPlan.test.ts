import { entryInputSchema, entryPatchSchema, fillSchema, planToListSchema, rangeFits, rangeQuerySchema, ruleInputSchema, slotsSchema } from "./mealPlan";

describe("rangeQuerySchema", () => {
  it("takes a valid range and rejects reversed, bogus and huge ones", () => {
    expect(rangeQuerySchema.safeParse({ from: "2026-12-01", to: "2027-01-10" }).success).toBe(true);
    expect(rangeQuerySchema.safeParse({ from: "2026-12-10", to: "2026-12-01" }).success).toBe(false);
    expect(rangeQuerySchema.safeParse({ from: "2026-13-01", to: "2026-12-01" }).success).toBe(false);
    expect(rangeQuerySchema.safeParse({ from: "2026-01-01", to: "2026-12-31" }).success).toBe(false);
  });
});

describe("rangeFits", () => {
  it("takes 62 days with both ends, not 63", () => {
    expect(rangeFits({ from: "2026-01-01", to: "2026-01-01" })).toBe(true);
    // 61 days after the start: 62 days in all
    expect(rangeFits({ from: "2026-01-01", to: "2026-03-03" })).toBe(true);
    expect(rangeFits({ from: "2026-01-01", to: "2026-03-04" })).toBe(false);
  });
});

describe("entry schemas", () => {
  it("needs exactly one of recipeId and title", () => {
    const base = { date: "2026-12-16", slotId: "s1" };
    expect(entryInputSchema.safeParse({ ...base, recipeId: "r1" }).success).toBe(true);
    expect(entryInputSchema.safeParse({ ...base, title: " Leftovers " }).data?.title).toBe("Leftovers");
    expect(entryInputSchema.safeParse(base).success).toBe(false);
    expect(entryInputSchema.safeParse({ ...base, recipeId: "r1", title: "x" }).success).toBe(false);
  });

  it("takes partial patches only", () => {
    expect(entryPatchSchema.safeParse({}).success).toBe(false);
    expect(entryPatchSchema.safeParse({ date: "2026-12-17" }).success).toBe(true);
    expect(entryPatchSchema.safeParse({ recipeId: "r", title: "t" }).success).toBe(false);
  });
});

describe("ruleInputSchema", () => {
  it("applies defaults and normalizes weekdays and slots", () => {
    const rule = ruleInputSchema.parse({ name: "Dinner", slotIds: ["a", "a"], weekdays: [5, 1, 1] });
    expect(rule).toEqual({ name: "Dinner", slotIds: ["a"], weekdays: [1, 5], categoryIds: [], labelId: null, labelScope: "household", maxTotalMinutes: null, maxDifficulty: null, noRepeatDays: null, notCookedDays: null, diet: null, avoids: [], ignoreDietaryNeeds: false, includeDiscover: false });
  });

  it("rejects rules without slots or weekdays", () => {
    expect(ruleInputSchema.safeParse({ name: "x", slotIds: [], weekdays: [1] }).success).toBe(false);
    expect(ruleInputSchema.safeParse({ name: "x", slotIds: ["a"], weekdays: [] }).success).toBe(false);
    expect(ruleInputSchema.safeParse({ name: "x", slotIds: ["a"], weekdays: [8] }).success).toBe(false);
  });
});

describe("other bodies", () => {
  it("needs at least one slot", () => {
    expect(slotsSchema.safeParse({ slots: [] }).success).toBe(false);
    expect(slotsSchema.safeParse({ slots: [{ name: "Snack" }] }).success).toBe(true);
  });

  it("takes a fill range only as a pair", () => {
    expect(fillSchema.safeParse({}).data).toEqual({ regenerate: false });
    expect(fillSchema.safeParse({ from: "2026-12-16" }).success).toBe(false);
    expect(fillSchema.safeParse({ from: "2026-12-16", to: "2026-12-20", regenerate: true }).success).toBe(true);
  });

  it("validates the shopping list range", () => {
    expect(planToListSchema.safeParse({ from: "2026-12-16", to: "2026-12-22" }).data?.servings).toEqual([]);
    expect(planToListSchema.safeParse({ from: "2026-12-22", to: "2026-12-16" }).success).toBe(false);
  });
});
