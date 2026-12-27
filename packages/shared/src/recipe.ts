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

/** The most a recipe takes: lengths of texts and lists. The imports cut what they read to these */
export const recipeLimits = {
  title: 200,
  description: 5000,
  note: 5000,
  unit: 40,
  /** Ingredient groups, and step groups */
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
/** Ingredient and step ids: a step id becomes the step picture's file name, so ids keep to characters that are safe in a path */
export const itemIdPattern = /^[\w-]{1,64}$/;
const itemIdSchema = z.string().regex(itemIdPattern, "Use letters, digits, - and _ only (at most 64)").default(newId);

/** The value of an ingredient's `food` that links it to no food, whatever its name says */
export const noFood = "none";

/**
 * Which food an ingredient is. Left out, it is matched by its name; a food id is a choice that stays; "none" links it
 * to nothing. Ids the server does not know (any more) count as left out.
 */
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

/** The id is what a step picture hangs on, so it stays when steps are reordered */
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

/** BCP-47 style short code such as `en`, `de` or `pt-BR` */
export const languageSchema = z.string().trim().regex(/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/, "Use a language code such as en or de");

/**
 * The fields of a recipe the API accepts, for a create and for a full update (PUT): every field not
 * sent falls back to its default, so a client sends the whole recipe. Unknown fields are dropped.
 * The checks across fields follow in `recipeInputSchema`. Labels are personal and set on their own route.
 */
export const recipeFieldsSchema = z.object({
  title: z.string().trim().min(1).max(recipeLimits.title),
  description: z.string().max(recipeLimits.description).default(""),
  language: languageSchema,
  visibility: z.enum(recipeVisibilities).default("private"),
  difficulty: z.number().int().min(0).max(5).default(0),
  /** The owner's own rating; null for none */
  rating: z.number().int().min(1).max(5).nullable().default(null),
  /** Seconds */
  prepTime: z.number().int().min(0).default(0),
  /** Seconds */
  cookingTime: z.number().int().min(0).default(0),
  /** What the recipe makes, e.g. 4 servings */
  amountsTo: z.object({ amount: z.number().min(0), unit: z.string().max(recipeLimits.unit).default("") }).default({ amount: 0, unit: "" }),
  ingredientCategories: z.array(ingredientGroupSchema).max(recipeLimits.groups).default([]),
  stepCategories: z.array(stepGroupSchema).max(recipeLimits.groups).default([]),
  note: z.string().max(recipeLimits.note).default(""),
  sources: z.array(sourceSchema).max(recipeLimits.sources).default([]),
  /** Ids of instance categories; unknown ids are rejected by the API */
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
  // A step points at its ingredients by id, so two with one id would make the reference ambiguous
  .refine((recipe) => allUnique(recipe.ingredientCategories.flatMap((group) => group.ingredients.map((ingredient) => ingredient.id))), {
    path: ["ingredientCategories"],
    message: "Ingredient ids must be unique",
  });

export type RecipeInput = z.output<typeof recipeInputSchema>;

/**
 * Optional beside the recipe in an update: the `updatedAt` of the recipe the edit started from. When the recipe
 * changed since, the update is refused with 409 `recipe_changed` instead of overwriting the newer version.
 */
export const recipeBaseSchema = z.object({ baseUpdatedAt: z.iso.datetime().optional() });

/**
 * Optional beside the recipe in a create: an id the client makes up once per new recipe and sends with every try, in case
 * an answer got lost. When a recipe of the same owner was created with it, the server answers with that recipe (200
 * instead of 201) and changes nothing.
 */
export const recipeCreateSchema = z.object({ createId: z.string().regex(itemIdPattern, "Use letters, digits, - and _ only (at most 64)").optional() });
export type Ingredient = RecipeInput["ingredientCategories"][number]["ingredients"][number];

const servingsWords = new Set(["serving", "servings", "portion", "portions", "person", "persons", "people", "portionen", "personen"]);

/** Whether the unit of what a recipe makes only says "servings" (an empty unit counts as servings too, see `nutritionPer`) */
export function isServingsUnit(unit: string): boolean {
  return servingsWords.has(unit.trim().toLowerCase());
}

/** What nutrition values are given for: one serving, one of what the recipe makes ("1 of 12 cookies"), or the whole recipe */
export const nutritionBases = ["serving", "unit", "recipe"] as const;
export type NutritionBasis = (typeof nutritionBases)[number];

/**
 * Servings when the recipe makes a number of servings (or a number without a unit), else one of its units ("1 of 12
 * cookies"). The whole recipe when it says nothing, or when it makes a weight or volume ("500 g"), which is no count.
 */
export function nutritionPer(amountsTo: RecipeInput["amountsTo"]): NutritionBasis {
  if (!(amountsTo.amount > 0)) return "recipe";
  if (amountsTo.unit.trim() === "" || isServingsUnit(amountsTo.unit)) return "serving";
  const unit = parseUnit(amountsTo.unit);
  return unit !== undefined && isMeasureUnit(unit) ? "recipe" : "unit";
}

/** Energy as the app shows it: to tens from 100 kcal up, to whole kcal below, so a light serving (4.5 kcal) does not read 0 */
export function roundKcal(kcal: number): number {
  return kcal < 100 ? Math.round(kcal) : Math.round(kcal / 10) * 10;
}

/** An estimate of a recipe's nutrition from the foods its ingredients are linked to (see docs/api.md) */
export interface RecipeNutrition {
  per: NutritionBasis;
  /** Rounded: kcal to tens from 100 kcal up and to whole kcal below, grams to one decimal under 10 g and whole grams above. A value a food does not have counts as 0 */
  values: Record<NutrientKey, number>;
  /** Ingredients with an amount whose food and weight are known */
  counted: number;
  /** Ingredients with an amount; "to taste" ones count neither way */
  total: number;
}
export type Step = RecipeInput["stepCategories"][number]["steps"][number];

export interface RecipeOwner {
  id: string;
  /** For the profile link `/u/:username`; the placeholder of deleted accounts has a reserved one and no profile */
  username: string;
  /** Falls back to the account name; "Deleted user" for the placeholder of deleted accounts */
  displayName: string;
}

/** Fields the server adds to every recipe it returns */
export interface RecipeMeta {
  id: string;
  owner: RecipeOwner;
  /** Prep plus cooking time, seconds */
  totalTime: number;
  /** ISO times */
  createdAt: string;
  updatedAt: string;
  hasCover: boolean;
  /** Which part of the cover shows where it is cropped; the centre without one */
  coverPosition: PicturePosition;
  /** Ids of the steps that have a picture */
  stepPictureIds: string[];
  /** Cache-busting version of the images in URLs; 0 without any */
  imageVersion: number;
  /** The viewer's own labels on this recipe, never anyone else's; empty for visitors */
  labelIds: string[];
  /** When the viewer or a member of their household last cooked it (ISO time); null if never, and for visitors */
  lastCookedAt: string | null;
  /** Whether the viewer has saved this recipe (someone else's public one) */
  saved: boolean;
  /** Set on copies: what they were made from; null otherwise */
  basedOn: RecipeOrigin | null;
  community: RecipeCommunity;
  /** The food each linked ingredient stands for, by ingredient id: chosen, or matched by its name. Unlinked ones are left out */
  ingredientFoods: Record<string, LinkedFood>;
  /** Estimated nutrition, per serving where the recipe says how many it makes; null when too little of it is known */
  nutrition: RecipeNutrition | null;
  /** The viewer's own copy of this recipe, the newest one; null when they have none, for visitors and on their own recipes */
  myCopyId: string | null;
}

/** The food an ingredient is linked to */
export interface LinkedFood {
  id: string;
  /** In the recipe's language (English for languages foods have no names in) */
  name: string;
  /** The ingredient name of TheMealDB its picture is looked up by: the food's own, else its English name */
  image: string | null;
  /** Its aisle, whose icon stands in when the picture cannot be shown */
  aisle: FoodAisle;
  /** Whether the owner chose it, rather than it being matched by the name */
  chosen: boolean;
}

/** What everyone rated a public recipe. Other states (private, household) show no community rating */
export interface RecipeCommunity {
  /** Average stars, null without ratings */
  average: number | null;
  count: number;
  /** The viewer's own stars; null if not rated, for visitors and on their own recipes */
  mine: number | null;
}

/** Body of `PUT /api/v1/recipes/:id/rating` */
export const ratingInputSchema = z.object({
  stars: z.number().int().min(1).max(5),
});

/** The original of a copy. Title and owner are live while the original is readable, else what it showed last */
export interface RecipeOrigin {
  recipeId: string;
  ownerId: string;
  title: string;
  /** "Deleted user" once the owner's account is gone */
  ownerName: string;
  /** The owner's current username, for the profile link; null once the account is gone */
  ownerUsername: string | null;
  /** Whether the viewer can still open the original (it is not deleted, and still public or theirs) */
  available: boolean;
  /** The key of the server the original is on, for a copy from a community; null for this server */
  serverKey: string | null;
}

/** A saved recipe that is gone or no longer public: it stays in the list as this stub */
export interface RecipeStub {
  id: string;
  title: string;
  owner: RecipeOwner;
  available: false;
  savedAt: string;
  /** When the owner deleted the recipe; null while it still exists (private or no longer shared) */
  deletedAt: string | null;
}

/** How long the owner is left alone after someone asked them to make a recipe public again, per person and recipe */
export const publicRequestDays = 7;

/** An entry of `GET /api/v1/saved` */
export interface SavedRecipe {
  recipeId: string;
  title: string;
  owner: RecipeOwner;
  available: boolean;
  savedAt: string;
  /** When the viewer last asked the owner to make it public again; null if never */
  requestedAt: string | null;
  /** When the owner deleted the recipe; null while it exists. A deleted recipe cannot be asked back */
  deletedAt: string | null;
  /** Whether asking the owner to make it public again can change anything: false for a deleted recipe, a deleted account, and a recipe that is still public but hidden for now */
  askable: boolean;
}

/** `GET /api/v1/recipes/:id` and the body of create and update. `rating` is the owner's: others get null */
export type Recipe = RecipeInput & RecipeMeta;

/** What a list returns: the recipe without the parts that are only needed on its page */
export type RecipeSummary = Omit<Recipe, "ingredientCategories" | "stepCategories" | "note" | "sources" | "ingredientFoods" | "nutrition" | "myCopyId">;

/** `all`: the viewer's own recipes and the ones they saved (gone ones as stubs), see `source` */
export const recipeScopes = ["mine", "household", "public", "all"] as const;
export const recipeSources = ["own", "saved"] as const;
/**
 * `notCookedRecently`: never cooked first, then the one cooked longest ago (by the viewer or their household).
 * `rating`: community average, ties by count, then newest; unrated last
 * `relevance`: best full-text match of `q` first; without `q` it is newest
 */
export const recipeSorts = ["newest", "title", "totalTime", "notCookedRecently", "rating", "relevance"] as const;
export type RecipeSort = (typeof recipeSorts)[number];

export const maxRecipePageSize = 200;

export const difficultyLevels = ["easy", "medium", "hard"] as const;
export type DifficultyLevel = (typeof difficultyLevels)[number];

/** The difficulty is stored as 1 to 5 (0 is unknown) and shown as three levels; from and to are both part of a level */
export const difficultyRanges: Record<DifficultyLevel, { from: number; to: number }> = {
  easy: { from: 1, to: 2 },
  medium: { from: 3, to: 3 },
  hard: { from: 4, to: 5 },
};

/** Query of `GET /api/v1/recipes` */
export const recipeListQuerySchema = z.object({
  scope: z.enum(recipeScopes).default("mine"),
  sort: z.enum(recipeSorts).default("newest"),
  ...pageFields({ size: 50, max: maxRecipePageSize }),
  /** With scope `all`: only own or only saved recipes */
  source: z.enum(recipeSources).optional(),
  /** Only recipes in this category */
  category: z.string().min(1).optional(),
  /** Only recipes the viewer put this label on */
  label: z.string().min(1).optional(),
  /** Full-text search over title, description, ingredients and category names; the last word also matches as a prefix */
  q: z.string().trim().max(maxSearchLength).optional(),
  /** Only recipes in this language */
  language: languageSchema.optional(),
  /** Only recipes whose preparation and cooking take less than this many seconds together; ones without a time do not count as quick */
  totalTimeUnder: z.coerce.number().int().min(1).optional(),
  /** Only recipes of this level; ones without a difficulty have none */
  difficulty: z.enum(difficultyLevels).optional(),
});

/** Query of `GET /api/v1/discover`: public recipes, no scope or source; without a `sort` see `discoverSortOf` */
export const discoverQuerySchema = recipeListQuerySchema.omit({ scope: true, source: true }).extend({
  sort: z.enum(recipeSorts).optional(),
  /** `here`: only this server's. `everywhere`: those of the servers it shares a community with too. The id of a community: only those of its other servers. Visitors always get `here` */
  from: z.union([z.enum(["here", "everywhere"]), idSchema]).default("here"),
});
export type DiscoverQuery = z.output<typeof discoverQuerySchema>;

/** How Discover is sorted: as asked, else the best match first while searching and the best rated first otherwise */
export function discoverSortOf<T extends RecipeSort>({ q, sort }: { q?: string; sort?: T }): T | "relevance" | "rating" {
  return sort ?? (q?.trim() ? "relevance" : "rating");
}

export type RecipeListQuery = z.output<typeof recipeListQuerySchema>;

/** Body of `POST /api/v1/recipes/:id/cooked`; without `cookedAt` it means now. Never in the future */
export const cookedInputSchema = z.object({
  cookedAt: z.iso.datetime({ offset: true }).optional(),
});

/** One "cooked it" entry; the history of a recipe holds the viewer's and their household members' */
export interface CookedEvent {
  id: string;
  recipeId: string;
  userId: string;
  /** Display name of whoever cooked it */
  userName: string;
  /** Their current username, for the profile link; null for the placeholder of deleted accounts */
  username: string | null;
  /** ISO time */
  cookedAt: string;
  /** Whether it is the viewer's own entry, the only kind they can delete */
  own: boolean;
}

export const cookingScopes = ["me", "household"] as const;
export type CookingScope = (typeof cookingScopes)[number];
/** The longest range one cooking history call takes (a month view shows up to 42 days, plus room for time zones) */
export const maxCookingHistoryDays = 62;

/**
 * Query of `GET /api/v1/cooked`: `from` is included, `to` is not (the start of the next month for a month view),
 * both ISO times with offset, so the client decides where its days begin. `me` is the viewer's own entries,
 * `household` those of their current household members (and theirs).
 */
export const cookingHistoryQuerySchema = z
  .object({
    from: z.iso.datetime({ offset: true }),
    to: z.iso.datetime({ offset: true }),
    scope: z.enum(cookingScopes).default("me"),
  })
  .refine((query) => Date.parse(query.from) < Date.parse(query.to), "from must be before to")
  .refine((query) => (Date.parse(query.to) - Date.parse(query.from)) / dayMs <= maxCookingHistoryDays, `At most ${maxCookingHistoryDays} days`);
export type CookingHistoryQuery = z.infer<typeof cookingHistoryQuerySchema>;

/** One entry of the cooking history: who cooked which readable recipe, and when */
export interface CookingHistoryEntry {
  id: string;
  /** ISO time */
  cookedAt: string;
  cook: { userId: string; name: string; username: string | null; own: boolean };
  recipe: RecipeSummary;
}

export type CookingHistory = {
  scope: CookingScope;
  /** Latest first */
  items: CookingHistoryEntry[];
  totals: { meals: number; recipes: number };
};

/** Body of `POST /api/v1/recipes/import-url` */
export const importUrlInputSchema = z.object({ url: z.string().trim().min(1).max(2000) });

/** What the import answers: the recipe in the editor's import format, and the page's picture when it had one (nothing is saved) */
export const importedRecipeSchema = z.object({
  recipe: z.record(z.string(), z.unknown()),
  cover: z.object({ contentType: z.string(), data: z.string().describe("Base64 of the image bytes") }).nullable(),
});
export type ImportedRecipeResult = z.infer<typeof importedRecipeSchema>;
