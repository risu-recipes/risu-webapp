import type { DiscoverRecipe } from "./community";
import type { FoodContent } from "./foods/contents";
import type { FoodAisle, NutrientKey } from "./foods/foodData";
import type { PicturePosition } from "./image";
import { z } from "zod";
import { dayMs } from "./calendarDate";
import { foodIdSchema } from "./foods/foodData";
import { idSchema, maxSearchLength, pageFields } from "./schemaParts";
import { stepTimerSchema } from "./stepTimer";
import { isMeasureUnit, parseUnit } from "./units";

export const recipeVisibilities = ["private", "household", "public"] as const;
export type RecipeVisibility = (typeof recipeVisibilities)[number];

/** Imports truncate to these */
export const recipeLimits = {
  title: 200,
  description: 5000,
  note: 5000,
  unit: 40,
  /** Ingredient and step groups */
  groups: 50,
  groupName: 100,
  ingredientsPerGroup: 300,
  ingredientName: 200,
  ingredientInfo: 500,
  stepsPerGroup: 300,
  stepText: 5000,
  ingredientsPerStep: 200,
  sources: 20,
  sourceName: 200,
  sourceUrl: 2000,
  categories: 20,
} as const;

const newId = () => crypto.randomUUID();
/** Path-safe: a step id becomes the picture's file name */
export const itemIdPattern = /^[\w-]{1,64}$/;
const itemIdSchema = z.string().regex(itemIdPattern, "Use letters, digits, - and _ only (at most 64)").default(newId);

/** Ingredient `food` value meaning no food */
export const noFood = "none";

/** Omitted = matched by name. Unknown ids count as omitted. */
export const ingredientFoodSchema = z
  .union([z.literal(noFood), foodIdSchema])
  .describe("Left out: matched to a food by the name. A food id (GET /api/v1/foods): this food. \"none\": no food.");

const ingredientSchema = z.object({
  id: itemIdSchema,
  name: z.string().max(recipeLimits.ingredientName),
  amount: z.number().min(0).default(0),
  unit: z.string().max(recipeLimits.unit).default(""),
  scales: z.boolean().optional(),
  info: z.string().max(recipeLimits.ingredientInfo).optional(),
  food: ingredientFoodSchema.optional(),
});

/** Step pictures hang on the id, surviving reorders */
export const stepSchema = z.object({
  id: itemIdSchema,
  text: z.string().max(recipeLimits.stepText),
  ingredientRefs: z.array(z.string().max(64)).max(recipeLimits.ingredientsPerStep).default([]),
  timer: stepTimerSchema.optional(),
});

const ingredientGroupSchema = z.object({
  name: z.string().max(recipeLimits.groupName).default(""),
  ingredients: z.array(ingredientSchema).max(recipeLimits.ingredientsPerGroup),
});

const stepGroupSchema = z.object({
  name: z.string().max(recipeLimits.groupName).default(""),
  steps: z.array(stepSchema).max(recipeLimits.stepsPerGroup),
});

const sourceSchema = z.object({
  name: z.string().max(recipeLimits.sourceName).default(""),
  url: z.string().max(recipeLimits.sourceUrl).default(""),
});

/** Like `en`, `de`, `pt-BR` */
export const languageSchema = z.string().trim().regex(/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/, "Use a language code such as en or de");

/**
 * For create and PUT: unsent fields reset to default, unknown ones drop. Cross checks are in
 * `recipeInputSchema`.
 */
export const recipeFieldsSchema = z.object({
  title: z.string().trim().min(1).max(recipeLimits.title),
  description: z.string().max(recipeLimits.description).default(""),
  language: languageSchema,
  visibility: z.enum(recipeVisibilities).default("private"),
  difficulty: z.number().int().min(0).max(5).default(0),
  /** Owner's; null = none */
  rating: z.number().int().min(1).max(5).nullable().default(null),
  /** Seconds */
  prepTime: z.number().int().min(0).default(0),
  /** Seconds */
  cookingTime: z.number().int().min(0).default(0),
  /** The yield, e.g. 4 servings */
  amountsTo: z.object({ amount: z.number().min(0), unit: z.string().max(recipeLimits.unit).default("") }).default({ amount: 0, unit: "" }),
  ingredientCategories: z.array(ingredientGroupSchema).max(recipeLimits.groups).default([]),
  stepCategories: z.array(stepGroupSchema).max(recipeLimits.groups).default([]),
  note: z.string().max(recipeLimits.note).default(""),
  sources: z.array(sourceSchema).max(recipeLimits.sources).default([]),
  /** Unknown ids are rejected */
  categoryIds: z
    .array(idSchema)
    .max(recipeLimits.categories)
    .default([])
    .transform((ids) => [...new Set(ids)]),
});

const allUnique = (ids: string[]) => new Set(ids).size === ids.length;

export const recipeInputSchema = recipeFieldsSchema
  .refine((recipe) => allUnique(recipe.stepCategories.flatMap((group) => group.steps.map((step) => step.id))), {
    path: ["stepCategories"],
    message: "Step ids must be unique",
  })
  // Steps reference ingredients by id, so ids must be unique
  .refine((recipe) => allUnique(recipe.ingredientCategories.flatMap((group) => group.ingredients.map((ingredient) => ingredient.id))), {
    path: ["ingredientCategories"],
    message: "Ingredient ids must be unique",
  });

export type RecipeInput = z.output<typeof recipeInputSchema>;

/** `updatedAt` the edit started from; a newer recipe gives 409 `recipe_changed` */
export const recipeBaseSchema = z.object({ baseUpdatedAt: z.iso.datetime().optional() });

/**
 * The client makes up one id per new recipe and sends it with every retry. If the recipe already exists, the
 * server answers with it (200) and changes nothing.
 */
export const recipeCreateSchema = z.object({ createId: z.string().regex(itemIdPattern, "Use letters, digits, - and _ only (at most 64)").optional() });
export type Ingredient = RecipeInput["ingredientCategories"][number]["ingredients"][number];

const servingsWords = new Set(["serving", "servings", "portion", "portions", "person", "persons", "people", "portionen", "personen"]);

/** Empty unit counts as servings (see `nutritionPer`) */
export function isServingsUnit(unit: string): boolean {
  return servingsWords.has(unit.trim().toLowerCase());
}

/** Per serving, per unit ("1 of 12 cookies") or whole recipe */
export const nutritionBases = ["serving", "unit", "recipe"] as const;
export type NutritionBasis = (typeof nutritionBases)[number];

/**
 * Servings when the unit says so or is missing, else one of its units. The whole recipe when nothing is given or
 * it is a weight or volume, which is no count.
 */
export function nutritionPer(amountsTo: RecipeInput["amountsTo"]): NutritionBasis {
  if (!(amountsTo.amount > 0)) return "recipe";
  if (amountsTo.unit.trim() === "" || isServingsUnit(amountsTo.unit)) return "serving";
  const unit = parseUnit(amountsTo.unit);
  return unit !== undefined && isMeasureUnit(unit) ? "recipe" : "unit";
}

/** To tens from 100 kcal, else whole, so 4.5 kcal does not read 0 */
export function roundKcal(kcal: number): number {
  return kcal < 100 ? Math.round(kcal) : Math.round(kcal / 10) * 10;
}

/** Estimate from linked foods (see docs/api.md) */
export interface RecipeNutrition {
  per: NutritionBasis;
  /**
   * kcal are rounded as in `roundKcal`, grams to one decimal below 10 and to whole grams above. A value a food
   * does not have counts as 0.
   */
  values: Record<NutrientKey, number>;
  /** Ingredients with an amount whose food and weight are known */
  counted: number;
  /** All ingredients with an amount; "to taste" ones are not included */
  total: number;
}
export type Step = RecipeInput["stepCategories"][number]["steps"][number];

export interface RecipeOwner {
  id: string;
  /** For `/u/:username`; deleted accounts have a reserved one, no profile */
  username: string;
  /** Else account name; "Deleted user" if deleted */
  displayName: string;
}

export interface RecipeMeta {
  id: string;
  owner: RecipeOwner;
  /** Seconds */
  totalTime: number;
  /** ISO */
  createdAt: string;
  updatedAt: string;
  hasCover: boolean;
  /** Centre without a cover */
  coverPosition: PicturePosition;
  stepPictureIds: string[];
  /** Cache-busting; 0 without images */
  imageVersion: number;
  /** Viewer's own only; empty for visitors */
  labelIds: string[];
  /** When the viewer or a household member last cooked it; null if never, and for visitors */
  lastCookedAt: string | null;
  saved: boolean;
  /** Null unless a copy */
  basedOn: RecipeOrigin | null;
  community: RecipeCommunity;
  /** By ingredient id; unlinked left out */
  ingredientFoods: Record<string, LinkedFood>;
  /** Per serving if known; null when too little is known */
  nutrition: RecipeNutrition | null;
  /** What in it does not suit the viewer's diet and allergies; empty for visitors */
  unsuitable: FoodContent[];
  /** Newest; null if none, for visitors and own recipes */
  myCopyId: string | null;
}

export interface LinkedFood {
  id: string;
  /** English if foods lack that language */
  name: string;
  /** The TheMealDB name its picture is looked up by: the food's own, else its English name */
  image: string | null;
  /** Its icon stands in without a picture */
  aisle: FoodAisle;
  /** Owner-chosen, not name-matched */
  chosen: boolean;
}

/** Public recipes only */
export interface RecipeCommunity {
  /** Null without ratings */
  average: number | null;
  count: number;
  /** Null if unrated, for visitors and own recipes */
  mine: number | null;
}

export const ratingInputSchema = z.object({
  stars: z.number().int().min(1).max(5),
});

/** Title and owner are live while readable, else last seen */
export interface RecipeOrigin {
  recipeId: string;
  ownerId: string;
  title: string;
  ownerName: string;
  /** Null once the account is gone */
  ownerUsername: string | null;
  /** Whether the viewer can still open the original: it exists and is public or theirs */
  available: boolean;
  /** Null for this server */
  serverKey: string | null;
}

/** Stub for a saved recipe gone or no longer public */
export interface RecipeStub {
  id: string;
  title: string;
  owner: RecipeOwner;
  available: false;
  savedAt: string;
  /** Null while it exists */
  deletedAt: string | null;
}

/** How many days someone must wait before asking for the same recipe again */
export const publicRequestDays = 7;

export interface SavedRecipe {
  recipeId: string;
  title: string;
  owner: RecipeOwner;
  available: boolean;
  savedAt: string;
  /** Null if never */
  requestedAt: string | null;
  /** Null while it exists */
  deletedAt: string | null;
  /**
   * Whether asking the owner can change anything: false for a deleted recipe or account, and for a public recipe
   * that is hidden for now
   */
  askable: boolean;
}

/** `rating` is the owner's; others get null */
export type Recipe = RecipeInput & RecipeMeta;

/** Without page-only fields */
export type RecipeSummary = Omit<Recipe, "ingredientCategories" | "stepCategories" | "note" | "sources" | "ingredientFoods" | "nutrition" | "unsuitable" | "myCopyId">;

/** `all`: own and saved (gone ones as stubs) */
export const recipeScopes = ["mine", "household", "public", "all"] as const;
export const recipeSources = ["own", "saved"] as const;
/**
 * `notCookedRecently` puts never cooked ones first. `rating` is the average, ties by count, then newest, unrated
 * last. `relevance` needs `q`, else it is newest.
 */
export const recipeSorts = ["newest", "title", "totalTime", "notCookedRecently", "rating", "relevance"] as const;
export type RecipeSort = (typeof recipeSorts)[number];

export const maxRecipePageSize = 200;

export const difficultyLevels = ["easy", "medium", "hard"] as const;
export type DifficultyLevel = (typeof difficultyLevels)[number];

/** Stored 1-5 (0 unknown), shown as 3 levels; ranges inclusive */
export const difficultyRanges: Record<DifficultyLevel, { from: number; to: number }> = {
  easy: { from: 1, to: 2 },
  medium: { from: 3, to: 3 },
  hard: { from: 4, to: 5 },
};

export const recipeListQuerySchema = z.object({
  scope: z.enum(recipeScopes).default("mine"),
  sort: z.enum(recipeSorts).default("newest"),
  ...pageFields({ size: 50, max: maxRecipePageSize }),
  /** Only with scope `all`: just the own or just the saved recipes */
  source: z.enum(recipeSources).optional(),
  category: z.string().min(1).optional(),
  /** Only recipes the viewer put this label on */
  label: z.string().min(1).optional(),
  /** Title, description, ingredients, categories; last word is a prefix */
  q: z.string().trim().max(maxSearchLength).optional(),
  language: languageSchema.optional(),
  /** Seconds; recipes without a time are excluded */
  totalTimeUnder: z.coerce.number().int().min(1).optional(),
  /** Recipes without difficulty never match */
  difficulty: z.enum(difficultyLevels).optional(),
});

/** `GET /api/v1/discover`; default sort: `discoverSortOf` */
export const discoverQuerySchema = recipeListQuerySchema.omit({ scope: true, source: true }).extend({
  sort: z.enum(recipeSorts).optional(),
  /**
   * `everywhere` adds community servers and recipe sources; a community id or a source's key means only its
   * recipes. Visitors get `here`.
   */
  from: z.union([z.enum(["here", "everywhere"]), idSchema]).default("here"),
});
export type DiscoverQuery = z.output<typeof discoverQuerySchema>;

/** Default: relevance while searching, else rating */
export function discoverSortOf<T extends RecipeSort>({ q, sort }: { q?: string; sort?: T }): T | "relevance" | "rating" {
  return sort ?? (q?.trim() ? "relevance" : "rating");
}

export type RecipeListQuery = z.output<typeof recipeListQuerySchema>;

/** `cookedAt` defaults to now, never future */
export const cookedInputSchema = z.object({
  cookedAt: z.iso.datetime({ offset: true }).optional(),
});

/** For `POST /api/v1/cooked`: a recipe of another server or a source, cooked without a copy */
export const cookedElsewhereInputSchema = z.object({ serverKey: z.string().min(1).max(100), recipeId: idSchema, cookedAt: cookedInputSchema.shape.cookedAt });
export type CookedElsewhereInput = z.infer<typeof cookedElsewhereInputSchema>;

/** A recipe's history holds the entries of the viewer and their household members */
export interface CookedEvent {
  id: string;
  recipeId: string;
  userId: string;
  /** Display name of whoever cooked it */
  userName: string;
  /** Null for deleted accounts */
  username: string | null;
  /** ISO */
  cookedAt: string;
  /** Only own entries can be deleted */
  own: boolean;
}

export const cookingScopes = ["me", "household"] as const;
export type CookingScope = (typeof cookingScopes)[number];
/** Month view (42 days) plus time zone room */
export const maxCookingHistoryDays = 62;

/** `from` inclusive, `to` exclusive (ISO with offset). `me`: own; `household`: current members. */
export const cookingHistoryQuerySchema = z
  .object({
    from: z.iso.datetime({ offset: true }),
    to: z.iso.datetime({ offset: true }),
    scope: z.enum(cookingScopes).default("me"),
  })
  .refine((query) => Date.parse(query.from) < Date.parse(query.to), "from must be before to")
  .refine((query) => (Date.parse(query.to) - Date.parse(query.from)) / dayMs <= maxCookingHistoryDays, `At most ${maxCookingHistoryDays} days`);
export type CookingHistoryQuery = z.infer<typeof cookingHistoryQuerySchema>;

export interface CookingHistoryEntry {
  id: string;
  /** ISO */
  cookedAt: string;
  cook: { userId: string; name: string; username: string | null; own: boolean };
  title: string;
  /** Null for a recipe from elsewhere whose server or source is gone or no longer has it */
  recipe: DiscoverRecipe | null;
}

export type CookingHistory = {
  scope: CookingScope;
  /** Latest first */
  items: CookingHistoryEntry[];
  totals: { meals: number; recipes: number };
};

export const importUrlInputSchema = z.object({ url: z.string().trim().min(1).max(2000) });

/** Editor import format; nothing is saved */
export const importedRecipeSchema = z.object({
  recipe: z.record(z.string(), z.unknown()),
  cover: z.object({ contentType: z.string(), data: z.string().describe("Base64 of the image bytes") }).nullable(),
});
export type ImportedRecipeResult = z.infer<typeof importedRecipeSchema>;
