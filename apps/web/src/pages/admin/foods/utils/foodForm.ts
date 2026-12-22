import type { FoodInput } from "@risu/shared/foods/foodApi";
import type { Food, FoodAisle, FoodLanguageCode, FoodNames, FoodUnits, NutrientKey, Nutrition } from "@risu/shared/foods/foodData";
import type { CountUnitId } from "@risu/shared/units";
import { foodLanguages, nutrientKeys } from "@risu/shared/foods/foodData";
import { sameFoodName } from "@risu/shared/foods/normalize";
import { COUNT_UNIT_IDS } from "@risu/shared/units";

/** One weight row: grams per count unit, null while the field is empty */
export interface WeightRow {
  unit: CountUnitId;
  grams: number | null;
}

/** What the food page edits; empty number fields are null, empty texts "" */
export interface FoodForm {
  names: Record<FoodLanguageCode, FoodNames>;
  parent: string | null;
  aisle: FoodAisle;
  weights: WeightRow[];
  density: number | null;
  nutrition: Nutrition;
  keepsDays: number | null;
  source: string;
  image: string;
}

export const emptyNutrition = (): Nutrition => Object.fromEntries(nutrientKeys.map((key) => [key, null])) as Nutrition;

const emptyNames = (): FoodNames => ({ name: "", plural: "", spellings: [] });

/** A new food; `name` (from "Not matched yet") goes into the language it was found in */
export function emptyFoodForm(name = "", language: FoodLanguageCode = "en"): FoodForm {
  const names = { en: emptyNames(), de: emptyNames() };
  names[language].name = name.trim();
  return { names, parent: null, aisle: "other", weights: [], density: null, nutrition: emptyNutrition(), keepsDays: null, source: "", image: "" };
}

export function foodToForm(food: Food): FoodForm {
  const names = Object.fromEntries(foodLanguages.map((language) => [language, { ...food.names[language], spellings: [...food.names[language].spellings] }])) as FoodForm["names"];
  const weights = COUNT_UNIT_IDS.flatMap((unit) => (food.units[unit] === undefined ? [] : [{ unit, grams: food.units[unit] ?? null }]));
  return {
    names,
    parent: food.parent,
    aisle: food.aisle,
    weights,
    density: food.density,
    nutrition: { ...emptyNutrition(), ...food.nutrition },
    keepsDays: food.keepsDays,
    source: food.source ?? "",
    image: food.image ?? "",
  };
}

/** A number field's value: NaN (emptied) and below-zero values count as not known */
export const fieldNumber = (value: number): number | null => (Number.isNaN(value) || value < 0 ? null : value);

const unitsOf = (weights: WeightRow[]): FoodUnits => Object.fromEntries(weights.flatMap(({ unit, grams }) => (grams && grams > 0 ? [[unit, grams]] : [])));

/** The body the API takes; a plural equal to the name is left out, so the server keeps them in step */
export function toFoodInput(form: FoodForm): FoodInput {
  const names = Object.fromEntries(
    foodLanguages.map((language) => {
      const own = form.names[language];
      const name = own.name.trim();
      const plural = own.plural.trim();
      return [language, { name, plural: plural === name ? "" : plural, spellings: own.spellings.map((spelling) => spelling.trim()).filter(Boolean) }];
    })
  ) as FoodInput["names"];
  const hasNutrition = nutrientKeys.some((key) => form.nutrition[key] !== null);
  return {
    names,
    parent: form.parent,
    aisle: form.aisle,
    units: unitsOf(form.weights),
    density: form.density && form.density > 0 ? form.density : null,
    nutrition: hasNutrition ? { ...form.nutrition } : null,
    keepsDays: form.keepsDays === null ? null : Math.round(form.keepsDays),
    source: form.source.trim() || null,
    image: form.image.trim() || null,
  };
}

export const hasName = (form: FoodForm): boolean => foodLanguages.some((language) => form.names[language].name.trim() !== "");

/** The spellings with one more, unless it is empty or already there (as the server compares names: case, accents and spaces aside) */
export function withSpelling(spellings: string[], spelling: string): string[] {
  const text = spelling.trim();
  if (!text || spellings.some((other) => sameFoodName(other, text))) return spellings;
  return [...spellings, text];
}

/** The next count unit a new weight row starts with: piece first, then the others in their order */
export function nextWeightUnit(weights: WeightRow[]): CountUnitId | undefined {
  const used = new Set(weights.map((row) => row.unit));
  return ["piece" as CountUnitId, ...COUNT_UNIT_IDS].find((unit) => !used.has(unit));
}

/** The first weight with grams, for the closed section's line ("piece 150 g") */
export const weightsSummary = (form: FoodForm): WeightRow | undefined => form.weights.find((row) => row.grams !== null && row.grams > 0);

/** The USDA id of a `usda:<id>` source, else undefined */
export function usdaIdOf(source: string): string | undefined {
  return /^usda:(\d+)$/.exec(source.trim())?.[1];
}

export const usdaSource = (id: number): string => `usda:${id}`;

/** The four values a USDA row shows, rounded for reading; a missing value shows as "?" */
export function usdaFigures(nutrition: Nutrition, format: (value: number) => string): Record<"kcal" | "protein" | "carbs" | "fat", string> {
  const show = (key: NutrientKey) => {
    const value = nutrition[key];
    return value === null ? "?" : format(key === "kcal" ? Math.round(value) : Math.round(value * 10) / 10);
  };
  return { kcal: show("kcal"), protein: show("protein"), carbs: show("carbs"), fat: show("fat") };
}
