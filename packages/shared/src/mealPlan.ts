import type { MealSlot } from "./category";
import type { CommunityRecipe, CommunityServer, DiscoverRecipe } from "./community";
import type { FoodContent } from "./foods/contents";
import type { PicturePosition } from "./image";
import type { ShoppingList } from "./shopping";
import { z } from "zod";
import { daysBetween, isCalendarDate } from "./calendarDate";
import { avoidedContentsSchema, dietSchema } from "./foods/dietaryNeeds";
import { atLeastOneField, idSchema } from "./schemaParts";

export const maxSlots = 8;
export const maxSlotNameLength = 30;
export const maxRules = 30;
export const maxRuleNameLength = 60;
export const maxEntryNoteLength = 300;
export const maxEntryTitleLength = 200;
export const defaultFillDays = 7;
export const maxFillDays = 28;
/** For query, fill and shopping list (a month view shows up to 42 days) */
export const maxRangeDays = 62;

export const ruleLabelScopes = ["household", "mine"] as const;
export type RuleLabelScope = (typeof ruleLabelScopes)[number];

export const entrySourceTypes = ["manual", "rule"] as const;
export type EntrySourceType = (typeof entrySourceTypes)[number];

export const calendarDateSchema = z.string().refine(isCalendarDate, "Use a date like 2026-12-16");
const note = z.string().trim().max(maxEntryNoteLength);
export const servingsSchema = z.number().positive().max(1000);

const rangeFields = { from: calendarDateSchema, to: calendarDateSchema };
const rangeIsValid = (range: { from: string; to: string }) => range.from <= range.to;
/** Both ends included */
export const rangeFits = (range: { from: string; to: string }) => daysBetween(range.from, range.to) < maxRangeDays;

/** Both ends included */
export const rangeQuerySchema = z.object(rangeFields).refine(rangeIsValid, "from must not be after to").refine(rangeFits, `At most ${maxRangeDays} days`);

/**
 * The full list in order; slots missing from it are removed with their entries. A list that removes slots is
 * refused when the plan changed since `baseVersion`.
 */
export const slotsSchema = z.strictObject({
  slots: z
    .array(z.strictObject({ id: idSchema.optional(), name: z.string().trim().min(1).max(maxSlotNameLength) }))
    .min(1)
    .max(maxSlots),
  baseVersion: z.number().int().min(0).optional(),
});

export const planSettingsSchema = z
  .strictObject({ fillDays: z.number().int().min(1).max(maxFillDays), useUpIngredients: z.boolean() })
  .partial()
  .refine(...atLeastOneField);

/** Recipe or manual text, never both */
const entryContent = {
  recipeId: idSchema.optional(),
  /** For a recipe Discover shows from another server or a source: its `server.key`. The plan then keeps a copy */
  serverKey: z.string().min(1).max(100).optional(),
  title: z.string().trim().min(1).max(maxEntryTitleLength).optional(),
};
const hasOneContent = (entry: { recipeId?: string; title?: string }) => (entry.recipeId === undefined) !== (entry.title === undefined);
const keyHasRecipe = [(entry: { recipeId?: string; serverKey?: string }) => entry.serverKey === undefined || entry.recipeId !== undefined, "Send the recipeId with the serverKey"] as const;

/** Replaces what the slot holds */
export const entryInputSchema = z
  .strictObject({ date: calendarDateSchema, slotId: idSchema, ...entryContent, servings: servingsSchema.nullable().default(null), note: note.default("") })
  .refine(hasOneContent, "Send a recipeId or a title")
  .refine(...keyHasRecipe);

/** Change recipe or text, or move (swapping with the target) */
export const entryPatchSchema = z
  .strictObject({ date: calendarDateSchema, slotId: idSchema, ...entryContent, servings: servingsSchema.nullable(), note })
  .partial()
  .refine(...atLeastOneField)
  .refine((patch) => patch.recipeId === undefined || patch.title === undefined, "Send a recipeId or a title, not both")
  .refine(...keyHasRecipe);

export const maxMealsAtOnce = 14 * maxSlots;

/** `POST /api/v1/meal-plan/meals`: several recipes at once */
export const addMealsSchema = z.strictObject({
  meals: z
    .array(z.strictObject({
      date: calendarDateSchema,
      slotId: idSchema,
      recipeId: idSchema,
      serverKey: entryContent.serverKey,
      /** The entry the slot is known to hold, or null for a free one. Else the meal is skipped. An entry changed to another meal keeps its id, hence the title */
      replaces: z.strictObject({ entryId: idSchema, title: z.string().max(maxEntryTitleLength) }).nullable(),
    }))
    .min(1)
    .max(maxMealsAtOnce)
    .refine((meals) => new Set(meals.map(({ date, slotId }) => `${date}|${slotId}`)).size === meals.length, "One meal per slot"),
});
export type AddMealsInput = z.output<typeof addMealsSchema>;

export interface AddMealsResult {
  added: number;
  skipped: number;
  /** For `POST /meal-plan/meals/undo`; null when nothing was added */
  undoId: string | null;
}

export const undoMealsSchema = z.strictObject({ undoId: idSchema });

const weekdays = z
  .array(z.number().int().min(1).max(7))
  .min(1)
  .max(7)
  .transform((days) => [...new Set(days)].sort((a, b) => a - b));

const ruleFields = {
  name: z.string().trim().min(1).max(maxRuleNameLength),
  slotIds: z
    .array(idSchema)
    .min(1)
    .max(maxSlots)
    .transform((ids) => [...new Set(ids)]),
  /** 1 = Monday, 7 = Sunday */
  weekdays,
  /** Empty = any */
  categoryIds: z
    .array(idSchema)
    .max(50)
    .transform((ids) => [...new Set(ids)])
    .default([]),
  labelId: idSchema.nullable().default(null),
  labelScope: z.enum(ruleLabelScopes).default("household"),
  /** Prep plus cooking, minutes */
  maxTotalMinutes: z.number().int().min(1).max(10_000).nullable().default(null),
  maxDifficulty: z.number().int().min(0).max(5).nullable().default(null),
  /** Skips recipes planned within this many days before or after the date */
  noRepeatDays: z.number().int().min(1).max(365).nullable().default(null),
  /** Skip recipes cooked in the last N days */
  notCookedDays: z.number().int().min(1).max(365).nullable().default(null),
  /** On top of what everyone in the plan needs */
  diet: dietSchema.default(null),
  avoids: avoidedContentsSchema.default([]),
  /** Only the rule's own `diet` and `avoids` count then */
  ignoreDietaryNeeds: z.boolean().default(false),
  /** Also recipes from everywhere in Discover that nobody saved */
  includeDiscover: z.boolean().default(false),
};

/** PUT replaces the rule */
export const ruleInputSchema = z.strictObject(ruleFields);

export const rulePreviewSchema = z.strictObject({
  ...ruleFields,
  name: ruleFields.name.optional().default(""),
  /** The rule being edited: the "mine" scope uses the labels of its creator, not the viewer's */
  ruleId: idSchema.optional(),
});

/** Without a range: today and the next `fillDays - 1` days */
export const fillSchema = z
  .strictObject({ ...rangeFields, regenerate: z.boolean().default(false) })
  .partial({ from: true, to: true })
  .refine((body) => (body.from === undefined) === (body.to === undefined), "Send from and to together")
  .refine((body) => body.from === undefined || body.to === undefined || (rangeIsValid({ from: body.from, to: body.to }) && rangeFits({ from: body.from, to: body.to })), `from must not be after to, at most ${maxRangeDays} days`);

/**
 * `servings` sets the total per recipe over the range (default: the sum of the entries). Entries already on the
 * list count towards it, so only the rest is added.
 */
export const planToListSchema = z
  .strictObject({ ...rangeFields, servings: z.array(z.strictObject({ recipeId: idSchema.describe("The entry's recipeId, or the id of its copy"), servings: servingsSchema })).max(200).default([]) })
  .refine(rangeIsValid, "from must not be after to")
  .refine(rangeFits, `At most ${maxRangeDays} days`);

export const suggestionsQuerySchema = z.object({ date: calendarDateSchema });

/** Per slot */
export const maxSuggestions = 3;

/** Uses what is bought for earlier days */
export interface MealPlanSuggestion {
  /** From another server or a source only when a rule includes Discover */
  recipe: DiscoverRecipe;
  /** Soonest to use first */
  shared: string[];
  /** Earliest first */
  days: string[];
  /** Number of its foods that neither the planned recipes nor the staples cover */
  toBuy: number;
}

export interface MealPlanSuggestions {
  suggestions: MealPlanSuggestion[];
}

/** Per answer */
export const maxMatches = 500;

export const matchesQuerySchema = z.object({ date: calendarDateSchema, slotId: idSchema, limit: z.coerce.number().int().min(1).max(maxMatches).default(50) });
export type MatchesQuery = z.output<typeof matchesQuerySchema>;

export interface MealPlanMatch {
  recipe: DiscoverRecipe;
  /** What it uses up from the days before; null when it shares nothing or the plan does not use up ingredients */
  useUp: Omit<MealPlanSuggestion, "recipe"> | null;
}

export interface MealPlanMatches {
  matches: MealPlanMatch[];
  total: number;
}

export type EntryInput = z.output<typeof entryInputSchema>;
export type EntryPatch = z.output<typeof entryPatchSchema>;
export type RuleInput = z.output<typeof ruleInputSchema>;
export type RuleFilters = z.output<typeof rulePreviewSchema>;
export type FillInput = z.output<typeof fillSchema>;
export type PlanToListInput = z.output<typeof planToListSchema>;

export interface MealPlanSlot {
  id: string;
  name: string;
  /** Default slot with unchanged name, for translation */
  key: MealSlot | null;
  position: number;
}

export interface PlanHousehold {
  id: string;
  name: string;
  /** Whose time zone the plan follows */
  manager: { userId: string; displayName: string };
}

export interface MealPlanInfo {
  id: string;
  /** Bumps on every change, to drop stale responses */
  version: number;
  household: PlanHousehold | null;
  /** Decides "today" and daily fill time: own or household manager's */
  timezone: string;
  /** Today in that zone */
  today: string;
  fillDays: number;
  useUpIngredients: boolean;
  slots: MealPlanSlot[];
}

export interface EntryRecipe {
  title: string;
  /** Seconds */
  totalTime: number;
  difficulty: number;
  /** The servings the recipe is written for, where the shopping list starts */
  servings: number;
  hasCover: boolean;
  /** For a copy, whose picture is not where those of recipes here are */
  coverThumbUrl: string | null;
  coverPosition: PicturePosition;
  imageVersion: number;
  /** A recipe without a cover gets its placeholder icon from its categories */
  categoryIds: string[];
}

/** A planned recipe from another server or a source. The plan holds a whole copy, so it stays when that is gone */
export interface PlannedCopy {
  id: string;
  server: CommunityServer;
  /** Its id there */
  recipeId: string;
  /** The viewer's newest own recipe made from it; null when they have none */
  myCopyId: string | null;
}

/** `GET /api/v1/meal-plan/recipes/:id`, with the id of a `PlannedCopy` */
export type PlannedRecipeView = CommunityRecipe & {
  /** False when its server or source is gone or no longer has it */
  isInDiscover: boolean;
};

export interface UnsuitableFor {
  userId: string;
  displayName: string;
  contents: FoodContent[];
}

export interface MealPlanEntry {
  id: string;
  date: string;
  slotId: string;
  /** Current title, else as when planned */
  title: string;
  /** Null for manual text and for a `copy` */
  recipeId: string | null;
  copy: PlannedCopy | null;
  /** False when the recipe was deleted or the viewer may not read it; `recipe` is null then */
  available: boolean;
  recipe: EntryRecipe | null;
  /** Whom the recipe does not suit and why; empty for a pick of a rule that ignores dietary needs */
  unsuitableFor: UnsuitableFor[];
  /** Null = recipe's servings on the shopping list */
  servings: number | null;
  note: string;
  /** `ruleName` is the rule's name at the time of the fill, as the rule may be gone */
  source: { type: EntrySourceType; ruleId: string | null; ruleName: string | null };
  /** Current `username`; null for deleted accounts */
  addedBy: { userId: string; displayName: string; username: string | null } | null;
}

export interface MealPlanRule extends RuleInput {
  id: string;
  /** Whose labels the "mine" label scope counts */
  createdBy: string | null;
  /** Null without account */
  createdByName: string | null;
  /** Ignores the no-repeat filter (date dependent) */
  matchCount: number;
  /**
   * A category or the label of the rule was deleted; with only deleted categories, or a deleted label, nothing
   * matches
   */
  broken: boolean;
}

/** `GET /api/v1/meal-plan?from=&to=` */
export interface MealPlanView {
  plan: MealPlanInfo;
  from: string;
  to: string;
  entries: MealPlanEntry[];
}

export interface MealPlanFillResult extends MealPlanView {
  /** Entries created by this call */
  filled: number;
}

export interface AddedRecipe {
  /** Or the id of the copy in the plan */
  recipeId: string;
  title: string;
  /** The servings this call added, and the multiplier that gets there from the recipe's own servings */
  servings: number;
  amountMultiplier: number;
  ingredientCount: number;
}

export interface PlanToListResult {
  list: ShoppingList;
  added: AddedRecipe[];
  /** Entries left out: manual texts, recipes that are gone or not readable, and entries the list already covers */
  skipped: { entryId: string; date: string; title: string; reason: "manual" | "unavailable" | "counted" }[];
}

export interface CalendarFeed {
  enabled: boolean;
  /**
   * Null when the feed is off, or when the server's auth secret changed since the link was made (create a new
   * one)
   */
  url: string | null;
  createdAt: string | null;
}
