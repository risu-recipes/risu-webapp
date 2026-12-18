import type { Ingredient } from "../../../models/recipe";
import { describe, expect, it } from "vitest";
import {
  buildImportSummary,
  buildMissingAmountWarning,
  findIngredientsWithoutAmount,
  hasNoAmount,
} from "./importSummary";

const ingredient = (name: string, amount: number): Ingredient => ({
  id: name,
  name,
  amount,
  unit: "",
});

describe("hasNoAmount", () => {
  it("is true for a zero amount", () => {
    expect(hasNoAmount({ amount: 0 })).toBe(true);
    expect(hasNoAmount({ amount: 0.5 })).toBe(false);
  });
});

describe("findIngredientsWithoutAmount", () => {
  it("finds named ingredients with amount 0", () => {
    const list = [ingredient("Salt", 0), ingredient("Flour", 200), ingredient("Pepper", 0)];
    expect(findIngredientsWithoutAmount(list).map((i) => i.name)).toEqual(["Salt", "Pepper"]);
  });

  it("ignores unnamed rows", () => {
    expect(findIngredientsWithoutAmount([ingredient("", 0)])).toEqual([]);
  });

  it("is empty when every amount is set", () => {
    expect(findIngredientsWithoutAmount([ingredient("Flour", 1)])).toEqual([]);
  });
});

describe("buildImportSummary", () => {
  it("counts ingredients and steps", () => {
    expect(buildImportSummary(3, 4, [])).toBe("Read 3 ingredients and 4 steps.");
  });

  it("uses the singular for one", () => {
    expect(buildImportSummary(1, 1, [])).toBe("Read 1 ingredient and 1 step.");
  });

  it("names matched categories", () => {
    expect(buildImportSummary(2, 2, [{ name: "Dinner" }])).toBe(
      "Read 2 ingredients and 2 steps. Category Dinner matched."
    );
    expect(buildImportSummary(2, 2, [{ name: "Dinner" }, { name: "Lunch" }])).toBe(
      "Read 2 ingredients and 2 steps. Categories Dinner, Lunch matched."
    );
  });
});

describe("buildMissingAmountWarning", () => {
  it("names one ingredient", () => {
    expect(buildMissingAmountWarning(["Salt"])).toBe(
      "\"Salt\" has no amount. It will show as to taste."
    );
  });

  it("lists several ingredients", () => {
    expect(buildMissingAmountWarning(["Salt", "Pepper", "Oil"])).toBe(
      "\"Salt\", \"Pepper\", and \"Oil\" have no amount. They will show as to taste."
    );
  });
});
