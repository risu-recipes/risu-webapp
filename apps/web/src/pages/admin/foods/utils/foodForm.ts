import type { FoodContent } from "@risu/shared/foods/contents";
import type { FoodInput } from "@risu/shared/foods/foodApi";
import type { Food, FoodAisle, FoodNames, FoodUnits, NutrientKey, Nutrition } from "@risu/shared/foods/foodData";
import type { ByFoodLanguage, FoodLanguageCode } from "@risu/shared/foods/foodLanguage";
import type { CountUnitId } from "@risu/shared/units";
import { nutrientKeys } from "@risu/shared/foods/foodData";
import { mapNames } from "@risu/shared/foods/search";
import { COUNT_UNIT_IDS } from "@risu/shared/units";
import { emptyNames, tidyNames } from "./foodNamesForm";

/** grams per count unit, null while the field is empty */
export interface WeightRow {
  unit: CountUnitId;
  grams: number | null;
}

/** Empty number fields are null, empty texts "" */
export interface FoodForm {
  /** A language without names is left out */
  names: ByFoodLanguage<FoodNames>;
  parent: string | null;
  aisle: FoodAisle;
  /** Null for what the built-in version or the parent contains */
  contains: FoodContent[] | null;
  weights: WeightRow[];
  density: number | null;
  nutrition: Nutrition;
  keepsDays: number | null;
  source: string;
  image: string;
}

export const emptyNutrition = (): Nutrition => Object.fromEntries(nutrientKeys.map((key) => [key, null])) as Nutrition;

/** `name` (from "Not matched yet") goes into the language it was found in */
export function emptyFoodForm(name = "", language: FoodLanguageCode = "en"): FoodForm {
  const names = name.trim() ? { [language]: { ...emptyNames(), name: name.trim() } } : {};
  return { names, parent: null, aisle: "other", contains: null, weights: [], density: null, nutrition: emptyNutrition(), keepsDays: null, source: "", image: "" };
}

export function foodToForm(food: Food): FoodForm {
  const weights = COUNT_UNIT_IDS.flatMap((unit) => (food.units[unit] === undefined ? [] : [{ unit, grams: food.units[unit] ?? null }]));
  return {
    // A plural equal to the name stays empty, so it goes along when the name changes
    names: mapNames(food.names, tidyNames),
    parent: food.parent,
    aisle: food.aisle,
    contains: food.contains,
    weights,
    density: food.density,
    nutrition: { ...emptyNutrition(), ...food.nutrition },
    keepsDays: food.keepsDays,
    source: food.source ?? "",
    image: food.image ?? "",
  };
}

/** NaN (emptied field) and below-zero values count as not known */
export const fieldNumber = (value: number): number | null => (Number.isNaN(value) || value < 0 ? null : value);

const unitsOf = (weights: WeightRow[]): FoodUnits => Object.fromEntries(weights.flatMap(({ unit, grams }) => (grams && grams > 0 ? [[unit, grams]] : [])));

export function toFoodInput(form: FoodForm): FoodInput {
  const hasNutrition = nutrientKeys.some((key) => form.nutrition[key] !== null);
  return {
    names: mapNames(form.names, tidyNames),
    parent: form.parent,
    aisle: form.aisle,
    contains: form.contains,
    units: unitsOf(form.weights),
    density: form.density && form.density > 0 ? form.density : null,
    nutrition: hasNutrition ? { ...form.nutrition } : null,
    keepsDays: form.keepsDays === null ? null : Math.round(form.keepsDays),
    source: form.source.trim() || null,
    image: form.image.trim() || null,
  };
}

/** piece first, then the others in their order */
export function nextWeightUnit(weights: WeightRow[]): CountUnitId | undefined {
  const used = new Set(weights.map((row) => row.unit));
  return ["piece" as CountUnitId, ...COUNT_UNIT_IDS].find((unit) => !used.has(unit));
}

export const weightsSummary = (form: FoodForm): WeightRow | undefined => form.weights.find((row) => row.grams !== null && row.grams > 0);

/** The USDA id of a `usda:<id>` source, else undefined */
export function usdaIdOf(source: string): string | undefined {
  return /^usda:(\d+)$/.exec(source.trim())?.[1];
}

export const usdaSource = (id: number): string => `usda:${id}`;

/** Rounded for reading; a missing value shows as "?" */
export function usdaFigures(nutrition: Nutrition, format: (value: number) => string): Record<"kcal" | "protein" | "carbs" | "fat", string> {
  const show = (key: NutrientKey) => {
    const value = nutrition[key];
    return value === null ? "?" : format(key === "kcal" ? Math.round(value) : Math.round(value * 10) / 10);
  };
  return { kcal: show("kcal"), protein: show("protein"), carbs: show("carbs"), fat: show("fat") };
}
