import type { Food } from "@risu/shared/foods/foodData";
import { foodInputSchema } from "@risu/shared/foods/foodApi";
import { describe, expect, it } from "vitest";
import { emptyFoodForm, emptyNutrition, fieldNumber, foodToForm, hasName, nextWeightUnit, toFoodInput, usdaFigures, usdaIdOf, weightsSummary, withSpelling } from "./foodForm";

const onion: Food = {
  id: "onion",
  names: { en: { name: "onion", plural: "onions", spellings: ["brown onion"] }, de: { name: "Zwiebel", plural: "Zwiebeln", spellings: [] } },
  parent: null,
  aisle: "produce",
  units: { piece: 150, slice: 10 },
  density: null,
  nutrition: { kcal: 40, protein: 1.1, fat: 0.1, saturatedFat: null, carbs: 9.3, sugar: 4.2, fibre: 1.7, salt: 0 },
  keepsDays: 30,
  source: "usda:170000",
  image: "Onion",
};

describe("foodForm", () => {
  it("turns a food into the form and back into the same input", () => {
    const form = foodToForm(onion);
    expect(form.weights).toEqual([
      { unit: "piece", grams: 150 },
      { unit: "slice", grams: 10 },
    ]);
    expect(form.source).toBe("usda:170000");
    const input = toFoodInput(form);
    expect(input.units).toEqual({ piece: 150, slice: 10 });
    expect(input.nutrition).toEqual(onion.nutrition);
    expect(input.keepsDays).toBe(30);
    expect(input.image).toBe("Onion");
    // What the server makes of it is the food again
    const { names, ...rest } = foodInputSchema.parse(input);
    expect(names).toEqual(onion.names);
    expect(rest).toEqual({ parent: null, aisle: "produce", units: onion.units, density: null, nutrition: onion.nutrition, keepsDays: 30, source: "usda:170000", image: "Onion" });
  });

  it("leaves out a plural that only repeats the name, empty spellings and empty weights", () => {
    const form = emptyFoodForm("Zzyzx paste");
    form.names.en.plural = "Zzyzx paste";
    form.names.en.spellings = ["  ", "zzyzx"];
    form.weights = [{ unit: "piece", grams: null }];
    const input = toFoodInput(form);
    expect(input.names.en).toEqual({ name: "Zzyzx paste", plural: "", spellings: ["zzyzx"] });
    expect(input.units).toEqual({});
  });

  it("sends no nutrition when every value is empty, and empty texts as null", () => {
    const input = toFoodInput(emptyFoodForm("Kale"));
    expect(input.nutrition).toBeNull();
    expect(input.source).toBeNull();
    expect(input.image).toBeNull();
    expect(input.aisle).toBe("other");
  });

  it("puts a found name into the language it was found in", () => {
    const form = emptyFoodForm(" Grünkohl ", "de");
    expect(form.names.de.name).toBe("Grünkohl");
    expect(form.names.en.name).toBe("");
    expect(hasName(form)).toBe(true);
    expect(hasName(emptyFoodForm())).toBe(false);
  });

  it("reads emptied and negative number fields as not known", () => {
    expect(fieldNumber(Number.NaN)).toBeNull();
    expect(fieldNumber(-1)).toBeNull();
    expect(fieldNumber(0)).toBe(0);
    expect(fieldNumber(4.5)).toBe(4.5);
  });

  it("adds a spelling once, whatever its case", () => {
    expect(withSpelling(["scallion"], " Spring onion ")).toEqual(["scallion", "Spring onion"]);
    expect(withSpelling(["scallion"], "Scallion")).toEqual(["scallion"]);
    // Compared as the server does: accents and spaces aside
    expect(withSpelling(["jalapeño"], "Jalapeno")).toEqual(["jalapeño"]);
    expect(withSpelling(["spring onion"], "spring  onion")).toEqual(["spring onion"]);
    expect(withSpelling(["scallion"], "  ")).toEqual(["scallion"]);
  });

  it("starts a new weight with piece, then the next free unit", () => {
    expect(nextWeightUnit([])).toBe("piece");
    expect(nextWeightUnit([{ unit: "piece", grams: 1 }])).toBe("pinch");
  });

  it("sums up the sections", () => {
    const form = foodToForm(onion);
    expect(weightsSummary(form)).toEqual({ unit: "piece", grams: 150 });
    expect(weightsSummary(emptyFoodForm())).toBeUndefined();
    expect(usdaIdOf("usda:170000")).toBe("170000");
    expect(usdaIdOf("my notes")).toBeUndefined();
  });

  it("rounds the figures of a USDA row and marks missing ones", () => {
    const figures = usdaFigures({ ...emptyNutrition(), kcal: 208.4, protein: 4.83, carbs: 46, fat: null }, String);
    expect(figures).toEqual({ kcal: "208", protein: "4.8", carbs: "46", fat: "?" });
  });
});
