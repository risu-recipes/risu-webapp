import { birthYearRange, goalPercentSteps, nutritionProfileSchema } from "./profile";

const body = { formula: "male", birthYear: 1992, heightCm: 180, weightKg: 78, activity: "light", goalPercent: 0 } as const;

function issues(value: unknown): Record<string, string> {
  const result = nutritionProfileSchema.safeParse(value);
  return Object.fromEntries((result.error?.issues ?? []).map((issue) => [issue.path.join("."), issue.message]));
}

describe("nutritionProfileSchema", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 11, 22));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("takes every body field, and fills the own number with null", () => {
    expect(nutritionProfileSchema.parse(body)).toEqual({ ...body, ownKcal: null });
  });

  it("takes an own number alone, or with some body fields", () => {
    expect(nutritionProfileSchema.parse({ ownKcal: 2200 })).toEqual({ formula: null, birthYear: null, heightCm: null, weightKg: null, activity: null, goalPercent: null, ownKcal: 2200 });
    expect(nutritionProfileSchema.parse({ ownKcal: 1800, weightKg: 64.5 })).toMatchObject({ ownKcal: 1800, weightKg: 64.5, formula: null });
  });

  it("names every missing body field at once without an own number", () => {
    expect(issues({ formula: "female", birthYear: 1800 })).toEqual({
      birthYear: "range",
      heightCm: "required",
      weightKg: "required",
      activity: "required",
      goalPercent: "required",
    });
  });

  it("is for adults only: 18 to 110 years old this year", () => {
    expect(birthYearRange(2026)).toEqual({ min: 1916, max: 2008 });
    expect(issues({ ...body, birthYear: 2008 })).toEqual({});
    expect(issues({ ...body, birthYear: 1916 })).toEqual({});
    expect(issues({ ...body, birthYear: 2009 })).toEqual({ birthYear: "range" });
    expect(issues({ ...body, birthYear: 1915 })).toEqual({ birthYear: "range" });
  });

  it.each([
    ["heightCm", 99],
    ["heightCm", 251],
    ["heightCm", 180.5],
    ["weightKg", 29.9],
    ["weightKg", 300.1],
    ["ownKcal", 799],
    ["ownKcal", 6001],
    ["goalPercent", -30],
    ["goalPercent", 30],
    ["goalPercent", 5],
    ["goalPercent", 10.5],
  ])("refuses %s %d", (field, value) => {
    expect(Object.keys(issues({ ...body, [field]: value }))).toEqual([field]);
  });

  it("takes the goal in steps of 10 from 20% less to 20% more", () => {
    for (const goalPercent of goalPercentSteps) expect(issues({ ...body, goalPercent })).toEqual({});
    expect(goalPercentSteps).toEqual([-20, -10, 0, 10, 20]);
  });

  it("takes the ends of the ranges", () => {
    expect(issues({ ...body, heightCm: 100, weightKg: 300, ownKcal: 800 })).toEqual({});
    expect(issues({ ...body, heightCm: 250, weightKg: 30, ownKcal: 6000 })).toEqual({});
  });

  it("refuses unknown fields and values", () => {
    expect(nutritionProfileSchema.safeParse({ ...body, sex: "male" }).success).toBe(false);
    expect(nutritionProfileSchema.safeParse({ ...body, activity: "couch" }).success).toBe(false);
    expect(nutritionProfileSchema.safeParse({ ...body, goalPercent: "lose" }).success).toBe(false);
    // The old keep, lose or gain is not taken any more
    expect(nutritionProfileSchema.safeParse({ ...body, goal: "keep" }).success).toBe(false);
  });
});
