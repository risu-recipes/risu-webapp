import type { Page } from "../page";
import type { FoodContent } from "./contents";
import type { AmbiguousWords, Food, FoodAisle, FoodHints } from "./foodData";
import type { ByFoodLanguage, FoodLanguageCode } from "./foodLanguage";
import type { MatchableFood } from "./matcher";
import { z } from "zod";
import { maxSearchLength, pageFields } from "../schemaParts";
import { sortContents } from "./contents";
import { foodAisles, foodSchema, foodUnitsSchema, nutritionSchema } from "./foodData";
import { fallbackFoodLanguage, foodLanguages } from "./foodLanguage";
import { sameFoodName } from "./normalize";

export interface FoodNameEntry extends MatchableFood {
  /** The broader food ("onion" for red onion) */
  parent: string | null;
  image: string | null;
  aisle: FoodAisle;
  /** Its own or its parent's; null is not checked yet */
  contains: FoodContent[] | null;
  /** Recipes using it (private ones count from 3 people up), for suggestion order */
  uses: number;
}

/** `GET /api/v1/foods`: linkable foods, with ETag */
export interface FoodNamesList {
  foods: FoodNameEntry[];
  ambiguous: AmbiguousWords;
  /** Meaning of ambiguous words by measure ("pepper" by the teaspoon is black pepper) */
  hints: FoodHints;
}

export const foodStatuses = ["builtIn", "changed", "own"] as const;
export type FoodStatus = (typeof foodStatuses)[number];

export const adminFoodFilters = ["all", "own", "changed", "deleted", "unchecked"] as const;
export type AdminFoodFilter = (typeof adminFoodFilters)[number];

export const maxAdminFoodPageSize = 200;

/** `GET /api/v1/admin/foods`: searches every language, sorts by `language` names */
export const adminFoodListQuerySchema = z.object({
  q: z.string().trim().max(maxSearchLength).optional(),
  filter: z.enum(adminFoodFilters).default("all"),
  language: z.enum(foodLanguages).default(fallbackFoodLanguage),
  ...pageFields({ size: 50, max: maxAdminFoodPageSize }),
});
export type AdminFoodListQuery = z.output<typeof adminFoodListQuerySchema>;

export interface AdminFoodSummary {
  id: string;
  names: ByFoodLanguage<{ name: string }>;
  /** Set when found by another name than the shown one */
  alsoKnownAs?: string;
  aisle: FoodAisle;
  /** Its own or its parent's; null is not checked yet */
  contains: FoodContent[] | null;
  status: FoodStatus;
  deleted: boolean;
}

export interface AdminFoodPage extends Page<AdminFoodSummary> {
  /** Per filter, ignoring the search */
  counts: Record<AdminFoodFilter, number>;
}

export interface AdminFood {
  food: Food;
  status: FoodStatus;
  deleted: boolean;
  /** What "Reset to built-in" restores */
  builtIn: Food | null;
  /** The broader food, which may be a deleted one */
  parent: AdminFoodSummary | null;
}

/** Ingredient names can be longer (200) */
export const maxFoodNameLength = 100;

export const fitsAsFoodName = (name: string) => name.trim().length <= maxFoodNameLength;

const optionalName = z.string().trim().max(maxFoodNameLength).default("");
/** A language without names is untranslated */
export const inputNamesSchema = z.object({
  name: optionalName,
  plural: optionalName,
  spellings: z.array(z.string().trim().max(maxFoodNameLength)).max(50).default([]),
});

/**
 * One language is enough. Missing plural takes the name; empty or repeated spellings drop. Other names need a
 * name in their language.
 */
export const foodInputSchema = z
  .object({
    names: z.partialRecord(z.enum(foodLanguages), inputNamesSchema),
    parent: foodSchema.shape.parent,
    aisle: z.enum(foodAisles).default("other"),
    contains: foodSchema.shape.contains,
    units: foodUnitsSchema.default({}),
    density: foodSchema.shape.density,
    nutrition: nutritionSchema.nullable().default(null),
    keepsDays: foodSchema.shape.keepsDays,
    source: foodSchema.shape.source,
    image: foodSchema.shape.image,
  })
  .transform((input, ctx) => {
    const names: Food["names"] = {};
    for (const language of foodLanguages) {
      const own = input.names[language];
      if (!own) continue;
      const spellings = own.spellings.filter((spelling, index) => spelling && own.spellings.findIndex((other) => sameFoodName(other, spelling)) === index);
      if (own.name) names[language] = { name: own.name, plural: own.plural || own.name, spellings };
      else if (own.plural || spellings.length > 0) ctx.addIssue({ code: "custom", path: ["names", language, "name"], message: "A plural or spelling needs a name in the same language" });
    }
    if (Object.keys(names).length === 0 && ctx.issues.length === 0) ctx.addIssue({ code: "custom", path: ["names"], message: "A food needs a name in at least one language" });
    return { ...input, names, contains: input.contains && sortContents(input.contains) };
  });
export type FoodInput = z.output<typeof foodInputSchema>;

export const foodSpellingInputSchema = z.object({
  language: z.enum(foodLanguages),
  spelling: z.string().trim().min(1).max(maxFoodNameLength),
});

export interface UnmatchedFoodName {
  name: string;
  recipes: number;
  /** The language most of those recipes are in */
  language: FoodLanguageCode;
  /** A food the name may be another spelling of */
  suggestion: { id: string; name: string } | null;
}

export interface UnmatchedFoodNames {
  items: UnmatchedFoodName[];
  ignored: string[];
}

export interface UnmatchedFoodNameCount {
  count: number;
}

export const ignoredNameSchema = z.object({ name: z.string().trim().min(1).max(200) });

export const usdaSearchQuerySchema = z.object({ q: z.string().trim().min(1).max(maxSearchLength) });
