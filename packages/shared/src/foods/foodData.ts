import type { CountUnitId } from "../units";
import type { ByFoodLanguage } from "./foodLanguage";
import { z } from "zod";
import { COUNT_UNIT_IDS } from "../units";
import { foodLanguages } from "./foodLanguage";
import { foodNameKey } from "./normalize";

export const foodAisles = ["produce", "dairy", "meat", "fish", "bakery", "pantry", "spices", "frozen", "drinks", "other"] as const;
export type FoodAisle = (typeof foodAisles)[number];

/** Per 100 g; every value may be unknown */
export const nutrientKeys = ["kcal", "protein", "fat", "saturatedFat", "carbs", "sugar", "fibre", "salt"] as const;
export type NutrientKey = (typeof nutrientKeys)[number];

/** Lowercase kebab-case, as the built-in ids are; "none" is the ingredient's "no food" and never a food's id */
export const foodIdPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const foodIdSchema = z.string().max(64).regex(foodIdPattern, "Use lowercase letters, digits and - only").refine((id) => id !== "none", "none is not a food id");

const nameText = z.string().trim().min(1).max(100);

export const foodNamesSchema = z.object({
  name: nameText,
  plural: nameText,
  spellings: z.array(nameText).max(50).default([]),
});
export type FoodNames = z.output<typeof foodNamesSchema>;

/** Every name of a food in one language: the name, the plural and the other spellings; none when the food is not translated into it */
export const namesOf = (names: FoodNames | undefined): string[] => (names ? [names.name, names.plural, ...names.spellings] : []);

const nutrientValue = z.number().min(0).max(10_000).nullable();
export const nutritionSchema = z.object(Object.fromEntries(nutrientKeys.map((key) => [key, nutrientValue.default(null)])) as Record<NutrientKey, z.ZodDefault<typeof nutrientValue>>);
export type Nutrition = Record<NutrientKey, number | null>;

const gramsPerUnit = z.number().positive().max(100_000);
export const foodUnitsSchema = z.partialRecord(z.enum(COUNT_UNIT_IDS as [CountUnitId, ...CountUnitId[]]), gramsPerUnit);
export type FoodUnits = Partial<Record<CountUnitId, number>>;

/** One food, as the built-in file and the admins' foods hold it */
export const foodSchema = z.object({
  id: foodIdSchema,
  /** By language, at least one; a language the food is not translated into is left out */
  names: z.partialRecord(z.enum(foodLanguages), foodNamesSchema).refine((names) => Object.keys(names).length > 0, "A food needs a name"),
  /** A broader food: red onion is a kind of onion */
  parent: foodIdSchema.nullable().default(null),
  aisle: z.enum(foodAisles).default("other"),
  /** Grams per count unit ("piece": 150) */
  units: foodUnitsSchema.default({}),
  /** Grams per millilitre */
  density: z.number().positive().max(30).nullable().default(null),
  nutrition: nutritionSchema.nullable().default(null),
  /** Roughly how many days it keeps at home */
  keepsDays: z.number().int().min(0).max(36_500).nullable().default(null),
  /** Where the nutrition came from: `usda:<fdc id>`, or "typical label values" where the USDA list has nothing close */
  source: z.string().max(100).nullable().default(null),
  /** The ingredient name of TheMealDB whose picture fits */
  image: z.string().max(100).nullable().default(null),
});
export type Food = z.output<typeof foodSchema>;

export const ambiguousWordsSchema = z.partialRecord(z.enum(foodLanguages), z.array(z.string().trim().min(1).max(100)));
export type AmbiguousWords = ByFoodLanguage<string[]>;

/** How an ingredient line is measured, which tells what an ambiguous word means (see `foodHintsSchema`) */
export const hintClasses = ["spice", "fresh", "count"] as const;
export type HintClass = (typeof hintClasses)[number];

/**
 * Meanings of ambiguous words by how the line is measured, per language: word -> class -> food id ("pepper" with no
 * amount or by the teaspoon is black pepper, "2 peppers" bell pepper). A class without a hint keeps the word unlinked.
 */
export const foodHintsSchema = z.partialRecord(z.enum(foodLanguages), z.record(z.string().trim().min(1).max(100), z.partialRecord(z.enum(hintClasses), foodIdSchema)));
export type FoodHints = ByFoodLanguage<Record<string, Partial<Record<HintClass, string>>>>;

/** `apps/api/src/lib/foods/data/foods.json` */
export const foodsFileSchema = z.object({
  version: z.number().int().min(1),
  foods: z.array(foodSchema),
  /** Words that mean several foods; they never link */
  ambiguous: ambiguousWordsSchema.default({}),
  hints: foodHintsSchema.default({}),
  /** Old id to new id, for foods that were merged */
  aliases: z.record(z.string(), foodIdSchema).default({}),
});
export type FoodsFile = z.output<typeof foodsFileSchema>;

export const usdaFoodSchema = z.object({
  id: z.number().int().positive(),
  name: z.string().min(1),
  nutrition: nutritionSchema,
});
/** A food of the USDA reference list (SR Legacy), nutrition per 100 g, as the admin's USDA search answers it */
export type UsdaFood = z.output<typeof usdaFoodSchema>;

/** `apps/api/src/lib/foods/data/usda.json`: the reference list the admin page fills nutrition from */
export const usdaFileSchema = z.object({
  source: z.string(),
  foods: z.array(usdaFoodSchema),
});
export type UsdaFile = z.output<typeof usdaFileSchema>;

/** The checks across foods a food list must pass: unique ids and names, parents that exist, no cycles, at most two levels */
export function foodListProblems(foods: Food[], ambiguous: AmbiguousWords = {}, hints: FoodHints = {}): string[] {
  const problems: string[] = [];
  const byId = new Map<string, Food>();
  for (const food of foods) {
    if (byId.has(food.id)) problems.push(`Duplicate id ${food.id}`);
    byId.set(food.id, food);
  }
  for (const language of foodLanguages) {
    const seen = new Map<string, string>();
    const ambiguousWords = new Set((ambiguous[language] ?? []).map(foodNameKey));
    for (const food of foods) {
      for (const text of new Set(namesOf(food.names[language]).map(foodNameKey))) {
        const other = seen.get(text);
        if (other && other !== food.id) problems.push(`"${text}" (${language}) is a name of ${other} and ${food.id}`);
        if (ambiguousWords.has(text)) problems.push(`"${text}" (${language}) of ${food.id} is in ambiguous`);
        seen.set(text, food.id);
      }
    }
  }
  for (const food of foods) {
    if (!food.parent) continue;
    const parent = byId.get(food.parent);
    if (!parent) problems.push(`Parent ${food.parent} of ${food.id} does not exist`);
    else if (parent.parent && byId.get(parent.parent)?.parent) problems.push(`${food.id} is more than two levels deep`);
    else if (parent.id === food.id || parent.parent === food.id) problems.push(`${food.id} is its own parent`);
  }
  for (const language of foodLanguages) {
    const words = new Set(ambiguous[language] ?? []);
    for (const [word, meanings] of Object.entries(hints[language] ?? {})) {
      if (!words.has(word)) problems.push(`Hint "${word}" (${language}) is not in ambiguous`);
      for (const id of Object.values(meanings)) {
        if (id && !byId.has(id)) problems.push(`Hint "${word}" (${language}) names ${id}, which does not exist`);
      }
    }
  }
  return problems;
}
