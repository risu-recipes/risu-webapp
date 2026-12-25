import type { Page } from "../page";
import type { AmbiguousWords, Food, FoodAisle, FoodHints } from "./foodData";
import type { ByFoodLanguage, FoodLanguageCode } from "./foodLanguage";
import type { MatchableFood } from "./matcher";
import { z } from "zod";
import { maxSearchLength, pageFields } from "../schemaParts";
import { foodAisles, foodSchema, foodUnitsSchema, nutritionSchema } from "./foodData";
import { fallbackFoodLanguage, foodLanguages } from "./foodLanguage";
import { sameFoodName } from "./normalize";

/** An entry of the names list the editor matches and suggests with */
export interface FoodNameEntry extends MatchableFood {
  /** The broader food ("onion" for red onion), for showing a food's family */
  parent: string | null;
  image: string | null;
  aisle: FoodAisle;
  /** How many recipes use it (public ones, and private ones once at least 3 people do), for the order of suggestions */
  uses: number;
}

/** `GET /api/v1/foods`: every food that can be linked, for the editor; answered with an ETag */
export interface FoodNamesList {
  foods: FoodNameEntry[];
  ambiguous: AmbiguousWords;
  /** What ambiguous words mean by how a line measures them ("pepper" by the teaspoon is black pepper) */
  hints: FoodHints;
}

/** Where a food comes from: the built-in list, the built-in list with an admin's changes, or an admin */
export const foodStatuses = ["builtIn", "changed", "own"] as const;
export type FoodStatus = (typeof foodStatuses)[number];

export const adminFoodFilters = ["all", "own", "changed", "deleted"] as const;
export type AdminFoodFilter = (typeof adminFoodFilters)[number];

export const maxAdminFoodPageSize = 200;

/** Query of `GET /api/v1/admin/foods`: searches every language, sorts by the names of `language` */
export const adminFoodListQuerySchema = z.object({
  q: z.string().trim().max(maxSearchLength).optional(),
  filter: z.enum(adminFoodFilters).default("all"),
  language: z.enum(foodLanguages).default(fallbackFoodLanguage),
  ...pageFields({ size: 50, max: maxAdminFoodPageSize }),
});
export type AdminFoodListQuery = z.output<typeof adminFoodListQuerySchema>;

/** A row of the admin's food list */
export interface AdminFoodSummary {
  id: string;
  names: ByFoodLanguage<{ name: string }>;
  /** Set when the search found it by another name than the one shown in `language` */
  alsoKnownAs?: string;
  aisle: FoodAisle;
  status: FoodStatus;
  deleted: boolean;
}

export interface AdminFoodPage extends Page<AdminFoodSummary> {
  /** How many foods each filter shows, without the search */
  counts: Record<AdminFoodFilter, number>;
}

/** `GET /api/v1/admin/foods/:id` */
export interface AdminFood {
  food: Food;
  status: FoodStatus;
  deleted: boolean;
  /** The food as the built-in list has it, for built-in foods (what "Reset to built-in" brings back) */
  builtIn: Food | null;
  /** The broader food, deleted ones too (the names list only has foods that can be linked) */
  parent: AdminFoodSummary | null;
}

/** The longest name or spelling a food can have; ingredient names can be longer (200) */
export const maxFoodNameLength = 100;

/** Whether an ingredient name fits as a food's name or spelling ("Not matched yet" offers to add only those) */
export const fitsAsFoodName = (name: string) => name.trim().length <= maxFoodNameLength;

const optionalName = z.string().trim().max(maxFoodNameLength).default("");
/** A food's names in one language as a body gives them; without any the food is not translated into it */
export const inputNamesSchema = z.object({
  name: optionalName,
  plural: optionalName,
  spellings: z.array(z.string().trim().max(maxFoodNameLength)).max(50).default([]),
});

/**
 * Body of creating or changing a food: a name in one language is enough, and a language without one is left out. A
 * missing plural takes the name; empty and repeated spellings are dropped. Other names need a name in their language.
 */
export const foodInputSchema = z
  .object({
    names: z.partialRecord(z.enum(foodLanguages), inputNamesSchema),
    parent: foodSchema.shape.parent,
    aisle: z.enum(foodAisles).default("other"),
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
    return { ...input, names };
  });
export type FoodInput = z.output<typeof foodInputSchema>;

/** Body of `POST /api/v1/admin/foods/:id/spellings`: one more spelling (from "Not matched yet") */
export const foodSpellingInputSchema = z.object({
  language: z.enum(foodLanguages),
  spelling: z.string().trim().min(1).max(maxFoodNameLength),
});

/** An ingredient name that matches no food, with how many recipes use it */
export interface UnmatchedFoodName {
  name: string;
  recipes: number;
  /** The language most of those recipes are in */
  language: FoodLanguageCode;
  /** A food the name may be another spelling of */
  suggestion: { id: string; name: string } | null;
}

/** `GET /api/v1/admin/foods/unmatched` */
export interface UnmatchedFoodNames {
  items: UnmatchedFoodName[];
  ignored: string[];
}

/** `GET /api/v1/admin/foods/unmatched/count`: how many names the "Not matched yet" page lists */
export interface UnmatchedFoodNameCount {
  count: number;
}

/** Body of `POST /api/v1/admin/foods/ignored` and query of `DELETE` there */
export const ignoredNameSchema = z.object({ name: z.string().trim().min(1).max(200) });

/** Query of `GET /api/v1/admin/foods/usda` */
export const usdaSearchQuerySchema = z.object({ q: z.string().trim().min(1).max(maxSearchLength) });
