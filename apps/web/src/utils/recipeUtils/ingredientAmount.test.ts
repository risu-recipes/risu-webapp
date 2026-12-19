import { describe, expect, it } from "vitest";
import {
  formatIngredientAmount,
  getScaledAmount,
  ingredientScales,
  isServingsUnit,
  isValidMultiplier,
  multiplierToServings,
  scalingOf,
  servingsToMultiplier,
} from "./ingredientAmount";

describe("formatIngredientAmount", () => {
  it("scales amounts that scale", () => {
    expect(formatIngredientAmount({ amount: 200, unit: "g" }, 1.5)).toBe("300 g");
  });

  it("picks the unit by size once the servings change, and keeps the author's unit otherwise", () => {
    expect(formatIngredientAmount({ amount: 750, unit: "g" }, 2)).toBe("1.5 kg");
    expect(formatIngredientAmount({ amount: 1500, unit: "g" }, 1)).toBe("1500 g");
    expect(formatIngredientAmount({ amount: 1500, unit: "g", scales: false }, 2)).toBe("1500 g");
  });

  it("keeps amounts that do not scale", () => {
    expect(
      formatIngredientAmount({ amount: 2, unit: "tbsp", scales: false }, 3)
    ).toBe("2 tbsp");
  });

  it("rounds to two decimals and drops a missing unit", () => {
    expect(formatIngredientAmount({ amount: 1, unit: "" }, 1 / 3)).toBe("0.33");
  });

  it("shows to taste without an amount", () => {
    expect(formatIngredientAmount({ amount: 0, unit: "" }, 2)).toBe("to taste");
  });

  it("scales first, then converts to the chosen system", () => {
    expect(formatIngredientAmount({ amount: 200, unit: "g" }, 2, "imperial")).toBe("14 oz");
    expect(formatIngredientAmount({ amount: 1, unit: "lb" }, 1, "metric")).toBe("455 g");
  });
});

describe("ingredientScales", () => {
  it("defaults to true", () => {
    expect(ingredientScales({})).toBe(true);
    expect(ingredientScales({ scales: true })).toBe(true);
  });

  it("is false only when set to false", () => {
    expect(ingredientScales({ scales: false })).toBe(false);
  });
});

describe("getScaledAmount", () => {
  it("scales when scales is undefined or true", () => {
    expect(getScaledAmount(2, undefined, 3)).toBe(6);
    expect(getScaledAmount(2, true, 0.5)).toBe(1);
  });

  it("keeps the amount when scales is false", () => {
    expect(getScaledAmount(2, false, 3)).toBe(2);
  });
});

describe("isValidMultiplier", () => {
  it("accepts finite numbers above zero", () => {
    expect(isValidMultiplier(0.25)).toBe(true);
    expect(isValidMultiplier(10)).toBe(true);
  });

  it("rejects zero, negatives, NaN and infinity", () => {
    expect(isValidMultiplier(0)).toBe(false);
    expect(isValidMultiplier(-1)).toBe(false);
    expect(isValidMultiplier(NaN)).toBe(false);
    expect(isValidMultiplier(Infinity)).toBe(false);
  });
});

describe("servingsToMultiplier", () => {
  it("divides the wanted servings by the base servings", () => {
    expect(servingsToMultiplier(6, 4)).toBe(1.5);
  });

  it("returns undefined for unusable input", () => {
    expect(servingsToMultiplier(NaN, 4)).toBeUndefined();
    expect(servingsToMultiplier(0, 4)).toBeUndefined();
    expect(servingsToMultiplier(-2, 4)).toBeUndefined();
    expect(servingsToMultiplier(4, 0)).toBeUndefined();
    expect(servingsToMultiplier(4, NaN)).toBeUndefined();
  });

  it("round-trips with multiplierToServings", () => {
    expect(multiplierToServings(servingsToMultiplier(6, 4)!, 4)).toBe(6);
  });
});

describe("scalingOf", () => {
  it("counts servings from what the recipe makes", () => {
    expect(scalingOf({ amount: 4 })).toEqual({ base: 4, isFactor: false, minValue: 1, step: 1 });
  });

  it("falls back to a factor from 1 for a recipe that makes nothing, so there are no fake servings", () => {
    expect(scalingOf({ amount: 0 })).toEqual({ base: 1, isFactor: true, minValue: 0.5, step: 0.5 });
    expect(servingsToMultiplier(2, scalingOf({ amount: 0 }).base)).toBe(2);
  });
});

describe("isServingsUnit", () => {
  it("knows the words for servings in English and German, whatever the case", () => {
    for (const unit of ["servings", "Serving", " Portionen ", "Personen", "people"]) expect(isServingsUnit(unit)).toBe(true);
    for (const unit of ["", "cake", "g", "Stück"]) expect(isServingsUnit(unit)).toBe(false);
  });
});
