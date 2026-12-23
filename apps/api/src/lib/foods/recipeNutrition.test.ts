import type { Food } from "@risu/shared/foods/foodData";
import type { Ingredient, RecipeInput } from "@risu/shared/recipe";
import { foodSchema } from "@risu/shared/foods/foodData";
import { describe, expect, it } from "bun:test";
import { readFoodsFile } from "./builtInFoods";
import { buildCatalog } from "./catalog";
import { nutritionOf } from "./recipeNutrition";

const food = (id: string, en: string, de: string, extra: Partial<Food> = {}): Food =>
  foodSchema.parse({ id, names: { en: { name: en, plural: `${en}s` }, de: { name: de, plural: de } }, ...extra });
const nutrition = (kcal: number, protein: number, fat: number, carbs: number, fibre: number | null, salt: number) => ({ kcal, protein, fat, carbs, fibre, salt, saturatedFat: null, sugar: null });

const catalog = buildCatalog(
  readFoodsFile(
    JSON.stringify({
      version: 1,
      foods: [
        food("flour", "Flour", "Mehl", { density: 0.5, nutrition: nutrition(360, 10, 1, 76, 3, 0) }),
        food("egg", "Egg", "Ei", { units: { piece: 50 }, nutrition: nutrition(140, 12, 10, 1, 0, 0.4) }),
        food("milk", "Milk", "Milch", { density: 1, nutrition: nutrition(60, 3, 3, 5, null, 0.1) }),
        food("salt", "Salt", "Salz", { nutrition: nutrition(0, 0, 0, 0, 0, 100) }),
        food("butter", "Butter", "Butter"),
      ],
    })
  ),
  []
);

let nextId = 0;
const line = (name: string, amount: number, unit = "", extra: Partial<Ingredient> = {}): Ingredient => ({ id: `i${nextId++}`, name, amount, unit, ...extra });
const recipe = (ingredients: Ingredient[], amountsTo: RecipeInput["amountsTo"] = { amount: 4, unit: "servings" }) => ({
  language: "en",
  amountsTo,
  ingredientCategories: [{ name: "", ingredients }],
});

// 500 g flour and two eggs: 1800 + 140 kcal, 50 + 12 g protein, 5 + 10 g fat, 380 + 1 g carbs, 15 g fibre, 0.4 g salt
const dough = () => [line("Flour", 500, "g"), line("Eggs", 2)];

describe("the nutrition of a recipe", () => {
  it("adds up the linked foods by weight and gives it per serving", () => {
    expect(nutritionOf(catalog, recipe(dough()))).toEqual({
      per: "serving",
      values: { kcal: 490, protein: 16, fat: 3.8, saturatedFat: 0, carbs: 95, sugar: 0, fibre: 3.8, salt: 0.1 },
      counted: 2,
      total: 2,
    });
  });

  it("weighs volumes by the food's density", () => {
    // 200 ml milk is 200 g: 120 kcal, on top of the dough's 1940
    expect(nutritionOf(catalog, recipe([...dough(), line("Milk", 200, "ml")]))?.values.kcal).toBe(520);
  });

  it("leaves out ingredients without an amount from both sides of the coverage", () => {
    const result = nutritionOf(catalog, recipe([...dough(), line("Salt", 0), line("Mystery herb", 0)]));
    expect(result).toMatchObject({ counted: 2, total: 2 });
  });

  it("is shown from 80% of the ingredients on, and not below", () => {
    const four = [...dough(), line("Milk", 100, "ml"), line("Flour", 100, "g")];
    expect(nutritionOf(catalog, recipe([...four, line("Mystery root", 1)]))).toMatchObject({ counted: 4, total: 5 });
    expect(nutritionOf(catalog, recipe([...dough(), line("Milk", 100, "ml"), line("Mystery root", 1)]))).toBeNull();
  });

  it("leaves out a little seasoning that cannot be counted", () => {
    // Two of four would be 50%: the unlinked pinch and the teaspoon without a known weight stay out of the count
    const seasoned = [...dough(), line("Mystery spice mix", 1, "pinch"), line("Butter", 1, "tsp"), line("Mystery herb", 1, "to taste")];
    expect(nutritionOf(catalog, recipe(seasoned))).toMatchObject({ counted: 2, total: 2, values: { kcal: 490 } });
    // A teaspoon that can be counted still counts
    expect(nutritionOf(catalog, recipe([...dough(), line("Milk", 1, "tsp")]))).toMatchObject({ counted: 3, total: 3 });
    // Larger amounts that cannot be counted still hold it back
    expect(nutritionOf(catalog, recipe([...dough(), line("Mystery root", 1), line("Butter", 1, "cup")]))).toBeNull();
  });

  it("weighs a pinch, a splash and a heaped spoon, and pieces named like the food", () => {
    // A splash of milk is 10 ml, a heaped tablespoon of flour 1.5 level ones: 60 kcal × 0.1 and 360 × 0.11 on top of 1940
    expect(nutritionOf(catalog, recipe([...dough(), line("Milk", 1, "splash"), line("Flour", 1, "heaped tbsp")], { amount: 0, unit: "" }))?.values.kcal).toBe(1990);
    expect(nutritionOf(catalog, recipe([line("Flour", 500, "g"), line("Eggs", 2, "Eggs")]))).toMatchObject({ counted: 2, total: 2 });
  });

  it("is not shown when the unknown ingredients make up too much of the weight", () => {
    // Four of five ingredients count, but the 1 kg of something unknown outweighs them
    const lines = [line("Flour", 100, "g"), line("Egg", 1), line("Milk", 100, "ml"), line("Salt", 5, "g"), line("Mystery meat", 1, "kg")];
    expect(nutritionOf(catalog, recipe(lines))).toBeNull();
  });

  it("does not count a food without nutrition, but weighs it", () => {
    const lines = [...dough(), line("Milk", 100, "ml"), line("Flour", 100, "g"), line("Butter", 100, "g")];
    expect(nutritionOf(catalog, recipe(lines))).toMatchObject({ counted: 4, total: 5 });
    expect(nutritionOf(catalog, recipe([...lines.slice(0, 4), line("Butter", 2, "kg")]))).toBeNull();
  });

  it("does not count an ingredient set to no food, and counts a chosen one", () => {
    expect(nutritionOf(catalog, recipe([line("Flour", 500, "g", { food: "none" }), line("Eggs", 2)]))).toBeNull();
    expect(nutritionOf(catalog, recipe([line("Grandma's special", 500, "g", { food: "flour" }), line("Eggs", 2)]))).toMatchObject({ counted: 2, total: 2 });
  });

  it("does not count an ingredient whose weight is unknown", () => {
    // Flour has no piece weight
    expect(nutritionOf(catalog, recipe([line("Flour", 2), line("Eggs", 2)]))).toBeNull();
  });

  it("is per serving for a number without a unit and for other words for servings", () => {
    for (const unit of ["", "Portionen", "people", " Servings "]) {
      expect(nutritionOf(catalog, recipe(dough(), { amount: 4, unit }))).toMatchObject({ per: "serving", values: { kcal: 490 } });
    }
  });

  it("is per piece of what the recipe makes when that is not servings, and for the whole recipe without an amount", () => {
    expect(nutritionOf(catalog, recipe(dough(), { amount: 12, unit: "cookies" }))).toMatchObject({ per: "unit", values: { kcal: 160, protein: 5.2 } });
    expect(nutritionOf(catalog, recipe(dough(), { amount: 0, unit: "" }))).toMatchObject({ per: "recipe", values: { kcal: 1940, protein: 62, salt: 0.4 } });
    // "Makes 600 g" is no count of anything: the values are for the whole recipe, not for one gram
    expect(nutritionOf(catalog, recipe(dough(), { amount: 600, unit: "g" }))).toMatchObject({ per: "recipe", values: { kcal: 1940, protein: 62 } });
  });

  it("rounds kcal to tens and grams to one decimal under 10 g", () => {
    // 104 g flour and 1.25 g salt for one: 374.4 kcal, 10.4 g protein, 1.04 g fat, 79.04 g carbs, 3.12 g fibre, 1.25 g salt
    expect(nutritionOf(catalog, recipe([line("Flour", 104, "g"), line("Salt", 1.25, "g")], { amount: 1, unit: "" }))?.values).toEqual({
      kcal: 370,
      protein: 10,
      fat: 1,
      saturatedFat: 0,
      carbs: 79,
      sugar: 0,
      fibre: 3.1,
      salt: 1.3,
    });
  });

  it("rounds kcal to whole ones under 100 kcal and to tens from there", () => {
    // Milk has 60 kcal in 100 g: 7.5 g is 4.5 kcal, 160 g is 96 kcal, 170 g is 102 kcal
    const milk = (grams: number) => nutritionOf(catalog, recipe([line("Milk", grams, "g")], { amount: 1, unit: "" }))?.values.kcal;
    expect(milk(7.5)).toBe(5);
    expect(milk(5)).toBe(3);
    expect(milk(160)).toBe(96);
    expect(milk(170)).toBe(100);
  });

  it("is not shown for a recipe with nothing to count or under 1 kcal", () => {
    expect(nutritionOf(catalog, recipe([]))).toBeNull();
    expect(nutritionOf(catalog, recipe([line("Salt", 0)]))).toBeNull();
    expect(nutritionOf(catalog, recipe([line("Salt", 5, "g")]))).toBeNull();
    // 1.5 g of milk is 0.9 kcal, 1.7 g just over 1 kcal
    expect(nutritionOf(catalog, recipe([line("Milk", 1.5, "g")], { amount: 1, unit: "" }))).toBeNull();
    expect(nutritionOf(catalog, recipe([line("Milk", 1.7, "g")], { amount: 1, unit: "" }))).toMatchObject({ values: { kcal: 1 } });
  });
});
