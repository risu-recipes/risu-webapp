import type { NutrientKey } from "../foods/foodData";
import { highlightRules, nutritionHighlights } from "./highlights";

const values = (patch: Partial<Record<NutrientKey, number>> = {}): Record<NutrientKey, number> => ({
  kcal: 500,
  protein: 10,
  carbs: 60,
  sugar: 5,
  fat: 15,
  saturatedFat: 4,
  fibre: 4,
  salt: 1,
  ...patch,
});

describe("nutritionHighlights", () => {
  it("finds nothing in an ordinary serving", () => {
    expect(nutritionHighlights(values())).toEqual([]);
  });

  it("calls protein high from 20% of the energy", () => {
    expect(nutritionHighlights(values({ protein: 25 }))).toEqual([{ key: "protein", kind: "good" }]);
    expect(nutritionHighlights(values({ protein: 24.9 }))).toEqual([]);
  });

  it("calls fibre high from 3 g per 100 kcal", () => {
    expect(nutritionHighlights(values({ fibre: 15 }))).toEqual([{ key: "fibre", kind: "good" }]);
    expect(nutritionHighlights(values({ fibre: 14.9 }))).toEqual([]);
  });

  it.each([
    ["salt", 1.8, 1.81],
    ["saturatedFat", 6, 6.1],
    ["fat", 21, 21.1],
    ["sugar", 27, 27.1],
  ] as const)("warns about %s above 30% of the reference day", (key, edge, above) => {
    expect(nutritionHighlights(values({ [key]: edge }))).toEqual([]);
    expect(nutritionHighlights(values({ [key]: above }))).toEqual([{ key, kind: "warn" }]);
  });

  it("puts the good ones first", () => {
    expect(nutritionHighlights(values({ kcal: 520, protein: 28, fat: 26, saturatedFat: 9, salt: 2.4, sugar: 30, fibre: 16 })).map(({ key }) => key)).toEqual([
      "protein",
      "fibre",
      "salt",
      "saturatedFat",
      "fat",
      "sugar",
    ]);
  });

  it("finds no good ones without energy", () => {
    expect(nutritionHighlights(values({ kcal: 0, protein: 5, fibre: 5 }))).toEqual([]);
  });
});

describe("highlightRules", () => {
  it("lists the limits nutritionHighlights goes by, the good ones first", () => {
    expect(highlightRules.map(({ key, kind, limit, unit }) => [key, kind, limit, unit])).toEqual([
      ["protein", "good", 20, "energyPercent"],
      ["fibre", "good", 3, "gramsPer100Kcal"],
      ["salt", "warn", 1.8, "grams"],
      ["saturatedFat", "warn", 6, "grams"],
      ["fat", "warn", 21, "grams"],
      ["sugar", "warn", 27, "grams"],
    ]);
  });
});
