import type { RecipeNutrition } from "@risu/shared/recipe";
import { dailyNeeds } from "@risu/shared/nutrition/dailyNeeds";
import { describe, expect, it } from "vitest";
import { makeCategory } from "../../test/recipeFixtures";
import { isComparable, leftOutIngredients, nutritionComparison, percentOf } from "./cardModel";

const estimate = (patch: Partial<RecipeNutrition> = {}): RecipeNutrition => ({
  per: "serving",
  values: { kcal: 520, protein: 28, fat: 26, saturatedFat: 9, carbs: 43, sugar: 6, fibre: 2, salt: 2.4 },
  counted: 9,
  total: 11,
  ...patch,
});
const servings = { amount: 4, unit: "servings" };
const dinner = { categories: [makeCategory({ id: "c1", name: "Dinner", mealShare: 35 })], amountsTo: servings };
const needs = dailyNeeds({ formula: "male", birthYear: 1992, heightCm: 180, weightKg: 78, activity: "light", goalPercent: 0, ownKcal: null }, 2026);

describe("isComparable", () => {
  it("compares servings and one of what the recipe makes, not the whole recipe", () => {
    expect(isComparable(estimate())).toBe(true);
    expect(isComparable(estimate({ per: "unit" }))).toBe(true);
    expect(isComparable(estimate({ per: "recipe" }))).toBe(false);
  });
});

describe("percentOf", () => {
  it("is whole percent, the exact share when it would round to 0, and 0 without a whole", () => {
    expect(percentOf(520, 2000)).toBe(26);
    expect(percentOf(5, 2000)).toBe(0.25);
    expect(percentOf(0, 2000)).toBe(0);
    expect(percentOf(5, 0)).toBe(0);
  });
});

describe("nutritionComparison", () => {
  it("compares with the 2,000 kcal reference day without a profile, with no meal or suggestion", () => {
    const comparison = nutritionComparison(estimate(), dinner, null)!;
    expect(comparison).toMatchObject({ isPersonal: false, percent: 26, meal: null, suggestion: null });
    expect(comparison.rows.map(({ key, percent, kind, isPart }) => [key, percent, kind, isPart])).toEqual([
      ["protein", 56, "good", false],
      ["carbs", 17, null, false],
      ["sugar", 7, null, true],
      ["fat", 37, "warn", false],
      ["saturatedFat", 45, "warn", true],
      ["fibre", 7, null, false],
      ["salt", 40, "warn", false],
    ]);
    expect(comparison.highlights.map((highlight) => highlight.key)).toEqual(["protein", "salt", "saturatedFat", "fat"]);
  });

  it("compares with the person's day and suggests servings for the recipe's meal", () => {
    const comparison = nutritionComparison(estimate(), dinner, needs)!;
    expect(comparison).toMatchObject({ isPersonal: true, percent: 22, meal: { name: "Dinner", share: 35 } });
    // 2390 × 0.35 = 836.5 kcal, 1.6 servings of 520: 1½, 780 kcal, 33% of the day
    expect(comparison.suggestion).toEqual({ kind: "servings", servings: 1.5, unit: null, kcal: 780, percent: 33 });
    expect(comparison.rows.find((row) => row.key === "protein")).toMatchObject({ grams: 28, percent: 45 });
  });

  it("keeps the highlights on the reference day with a profile", () => {
    expect(nutritionComparison(estimate(), dinner, needs)!.highlights).toEqual(nutritionComparison(estimate(), dinner, null)!.highlights);
  });

  it("suggests one of what the recipe makes in the recipe's own word, as a main meal without a category share", () => {
    const baguette = nutritionComparison(estimate({ per: "unit" }), { categories: [makeCategory({ id: "c3", name: "Breakfast" })], amountsTo: { amount: 3, unit: " Baguettes " } }, needs)!;
    expect(baguette.suggestion).toMatchObject({ servings: 1.5, unit: "Baguettes" });
    expect(baguette.meal).toEqual({ name: null, share: 35 });
  });

  it("takes the largest share among the recipe's categories, named after its category as written", () => {
    // 2390 × 0.1 = 239 kcal; ÷ 120 = 2
    const snack = nutritionComparison(estimate({ values: { ...estimate().values, kcal: 120 } }), { ...dinner, categories: [makeCategory({ id: "c2", name: "Kleinigkeiten", mealShare: 10 })] }, needs)!;
    expect(snack.suggestion).toMatchObject({ servings: 2 });
    expect(snack.meal).toEqual({ name: "Kleinigkeiten", share: 10 });
    const categories = [makeCategory({ id: "a", name: "Quick & Easy" }), makeCategory({ id: "b", name: "Am Morgen", mealShare: 25 }), makeCategory({ id: "c", name: "Sweets", mealShare: 10 })];
    const morning = nutritionComparison(estimate(), { ...dinner, categories }, needs)!;
    expect(morning.meal).toEqual({ name: "Am Morgen", share: 25 });
    // 2390 × 0.25 = 597.5 kcal; ÷ 520 = 1.1: 1 serving, 520 kcal, 22% of the day
    expect(morning.suggestion).toEqual({ kind: "servings", servings: 1, unit: null, kcal: 520, percent: 22 });
  });

  it("reads well for a light serving: a share under one percent and whole kcal in the suggestion", () => {
    const broth = estimate({ values: { kcal: 5, protein: 0.3, fat: 0, saturatedFat: 0, carbs: 0.8, sugar: 0.2, fibre: 0, salt: 0.9 } });
    const reference = nutritionComparison(broth, dinner, null)!;
    expect(reference.percent).toBe(0.25);
    expect(reference.rows.find((row) => row.key === "fat")).toMatchObject({ grams: 0, percent: 0 });
    const personal = nutritionComparison(broth, dinner, needs)!;
    expect(personal.percent).toBeGreaterThan(0);
    expect(personal.percent).toBeLessThan(0.5);
    // 2390 × 0.35 = 836.5 kcal would be 167½ servings of 5 kcal: a light dish of 5 kcal a serving
    expect(personal.suggestion).toEqual({ kind: "light", unit: null, kcal: 5 });
    // 2390 × 0.01 = 23.9 kcal: 1½ servings of 15 kcal, 22.5 kcal, written as 23 (not rounded to 20)
    const tea = nutritionComparison(estimate({ values: { ...broth.values, kcal: 15 } }), { ...dinner, categories: [makeCategory({ id: "s", name: "Snack", mealShare: 1 })] }, needs)!;
    expect(tea.suggestion).toMatchObject({ servings: 1.5, kcal: 23, percent: 1 });
  });

  it("compares one of several units like a serving, and leaves out the whole recipe", () => {
    // "1 of 3 baguettes": the values are already for one baguette
    const one = nutritionComparison(estimate({ per: "unit" }), { ...dinner, amountsTo: { amount: 3, unit: "baguettes" } }, needs)!;
    expect(one).toMatchObject({ isPersonal: true, percent: 22 });
    expect(one.rows).toEqual(nutritionComparison(estimate(), dinner, needs)!.rows);
    expect(one.highlights).toEqual(nutritionComparison(estimate(), dinner, needs)!.highlights);
    expect(nutritionComparison(estimate({ per: "recipe" }), dinner, needs)).toBeNull();
  });
});

describe("leftOutIngredients", () => {
  const food = { id: "pork", name: "Pork", image: null, aisle: "meat", chosen: false } as const;
  const recipe = (amounts: [string, number, boolean, string?][]) => ({
    ingredientCategories: [{ name: "", ingredients: amounts.map(([name, amount, , unit = ""], index) => ({ id: `i${index}`, name, amount, unit })) }],
    ingredientFoods: Object.fromEntries(amounts.flatMap(([, , linked], index) => (linked ? [[`i${index}`, food]] : []))),
  });

  it("names the ingredients without a food when they are the ones left out", () => {
    expect(leftOutIngredients(recipe([["Pork", 450, true], ["Mystery spice", 1, false], ["Salt", 0, false]]), estimate({ counted: 1, total: 2 }))).toEqual(["Mystery spice"]);
  });

  it("does not name a small measure without a food, which counts neither way", () => {
    const lines: [string, number, boolean, string?][] = [["Pork", 450, true], ["Mystery spice", 1, false], ["Spice mix", 1, false, "pinch"]];
    expect(leftOutIngredients(recipe(lines), estimate({ counted: 1, total: 2 }))).toEqual(["Mystery spice"]);
  });

  it("names nothing when other ingredients were left out too", () => {
    expect(leftOutIngredients(recipe([["Pork", 450, true], ["Mystery spice", 1, false]]), estimate({ counted: 0, total: 2 }))).toEqual([]);
  });

  it("suggests up to 20 servings, and calls a lighter recipe a light dish", () => {
    const withKcal = (kcal: number) => nutritionComparison(estimate({ values: { ...estimate().values, kcal } }), dinner, needs)!.suggestion;
    // 2390 × 0.35 = 836.5 kcal of a 42 kcal serving: 20 servings, 840 kcal
    expect(withKcal(42)).toMatchObject({ kind: "servings", servings: 20, kcal: 840 });
    // Of a 40 kcal serving it would be 21
    expect(withKcal(40)).toEqual({ kind: "light", unit: null, kcal: 40 });
    const crackers = nutritionComparison(estimate({ per: "unit", values: { ...estimate().values, kcal: 12.4 } }), { ...dinner, amountsTo: { amount: 30, unit: " Crackers " } }, needs)!;
    expect(crackers.suggestion).toEqual({ kind: "light", unit: "Crackers", kcal: 12 });
  });
});
