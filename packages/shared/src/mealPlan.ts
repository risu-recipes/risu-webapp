import type { MealSlot } from "./category";
import type { PicturePosition } from "./image";
import type { RecipeSummary } from "./recipe";
import type { ShoppingList } from "./shopping";
import { z } from "zod";
import { daysBetween, isCalendarDate } from "./calendarDate";
import { atLeastOneField, idSchema } from "./schemaParts";

export const maxSlots = 8;
export const maxSlotNameLength = 30;
export const maxRules = 30;
export const maxRuleNameLength = 60;
export const maxEntryNoteLength = 300;
export const maxEntryTitleLength = 200;
export const defaultFillDays = 7;
export const maxFillDays = 28;
/** The longest range any query, fill or shopping list call takes (a month view shows up to 42 days) */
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
/** Whether a range of calendar dates spans at most `maxRangeDays` days, both ends included */
export const rangeFits = (range: { from: string; to: string }) => daysBetween(range.from, range.to) < maxRangeDays;

/** Query of `GET /api/v1/meal-plan`; both ends are included */
export const rangeQuerySchema = z.object(rangeFields).refine(rangeIsValid, "from must not be after to").refine(rangeFits, `At most ${maxRangeDays} days`);

/**
 * Body of `PUT /api/v1/meal-plan/slots`: the full list in order. Slots with an `id` are kept (and renamed), the others are new, missing ones are removed with their entries.
 * `baseVersion` is the plan version the list was read at: a list that would remove slots is refused when the plan changed since.
 */
export const slotsSchema = z.strictObject({
  slots: z
    .array(z.strictObject({ id: idSchema.optional(), name: z.string().trim().min(1).max(maxSlotNameLength) }))
    .min(1)
    .max(maxSlots),
  baseVersion: z.number().int().min(0).optional(),
});

/** Body of `PATCH /api/v1/meal-plan/settings` */
export const planSettingsSchema = z
  .strictObject({ fillDays: z.number().int().min(1).max(maxFillDays), showPastDays: z.boolean(), useUpIngredients: z.boolean() })
  .partial()
  .refine(...atLeastOneField);

/** An entry holds a recipe or a manual text, never both */
const entryContent = {
  recipeId: idSchema.optional(),
  title: z.string().trim().min(1).max(maxEntryTitleLength).optional(),
};
const hasOneContent = (entry: { recipeId?: string; title?: string }) => (entry.recipeId === undefined) !== (entry.title === undefined);

/** Body of `POST /api/v1/meal-plan/entries`; replaces whatever the slot holds */
export const entryInputSchema = z
  .strictObject({ date: calendarDateSchema, slotId: idSchema, ...entryContent, servings: servingsSchema.nullable().default(null), note: note.default("") })
  .refine(hasOneContent, "Send a recipeId or a title");

/** Body of `PATCH /api/v1/meal-plan/entries/:id`: swap the recipe or text, or move to another date or slot (swapping with what is there) */
export const entryPatchSchema = z
  .strictObject({ date: calendarDateSchema, slotId: idSchema, ...entryContent, servings: servingsSchema.nullable(), note })
  .partial()
  .refine(...atLeastOneField)
  .refine((patch) => patch.recipeId === undefined || patch.title === undefined, "Send a recipeId or a title, not both");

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
  /** 1 (Monday) to 7 (Sunday) */
  weekdays,
  /** Empty for any category */
  categoryIds: z
    .array(idSchema)
    .max(50)
    .transform((ids) => [...new Set(ids)])
    .default([]),
  labelId: idSchema.nullable().default(null),
  labelScope: z.enum(ruleLabelScopes).default("household"),
  /** Prep plus cooking time, in minutes */
  maxTotalMinutes: z.number().int().min(1).max(10_000).nullable().default(null),
  maxDifficulty: z.number().int().min(0).max(5).nullable().default(null),
  /** Skip recipes planned within this many days of the date, before or after */
  noRepeatDays: z.number().int().min(1).max(365).nullable().default(null),
  /** Skip recipes cooked in the last N days */
  notCookedDays: z.number().int().min(1).max(365).nullable().default(null),
};

/** Body of `POST` and `PUT /api/v1/meal-plan/rules`; PUT replaces the rule */
export const ruleInputSchema = z.strictObject(ruleFields);

/** Body of `POST /api/v1/meal-plan/rules/preview`: the filters of a rule being edited */
export const rulePreviewSchema = z.strictObject({
  ...ruleFields,
  name: ruleFields.name.optional().default(""),
  /** The rule being edited: its creator's labels count for the "mine" scope, not the viewer's */
  ruleId: idSchema.optional(),
});

/** Body of `POST /api/v1/meal-plan/fill`. Without a range it fills today and the next `fillDays - 1` days */
export const fillSchema = z
  .strictObject({ ...rangeFields, regenerate: z.boolean().default(false) })
  .partial({ from: true, to: true })
  .refine((body) => (body.from === undefined) === (body.to === undefined), "Send from and to together")
  .refine((body) => body.from === undefined || body.to === undefined || (rangeIsValid({ from: body.from, to: body.to }) && rangeFits({ from: body.from, to: body.to })), `from must not be after to, at most ${maxRangeDays} days`);

/**
 * Body of `POST /api/v1/meal-plan/shopping-list`. `servings` overrides, per recipe, the total servings to shop for
 * over the whole range (default: the sum of the entries' servings, each entry counting its own or the recipe's).
 * Entries of the range that an earlier call put on the list count towards it with their planned servings: only the
 * rest is added.
 */
export const planToListSchema = z
  .strictObject({ ...rangeFields, servings: z.array(z.strictObject({ recipeId: idSchema, servings: servingsSchema })).max(200).default([]) })
  .refine(rangeIsValid, "from must not be after to")
  .refine(rangeFits, `At most ${maxRangeDays} days`);

/** Query of `GET /api/v1/meal-plan/suggestions`: the day of the slot to suggest recipes for */
export const suggestionsQuerySchema = z.object({ date: calendarDateSchema });

/** At most this many suggestions per slot */
export const maxSuggestions = 3;

/** A recipe that uses what is bought for the days before the slot */
export interface MealPlanSuggestion {
  recipe: RecipeSummary;
  /** The fresh foods it shares with the planned recipes, the soonest to use first */
  shared: string[];
  /** The days of the planned recipes those foods were bought for, earliest first */
  days: string[];
  /** Its foods that neither those recipes nor the staples cover */
  toBuy: number;
}

/** `GET /api/v1/meal-plan/suggestions` */
export interface MealPlanSuggestions {
  suggestions: MealPlanSuggestion[];
}

/** The most matches one answer holds */
export const maxMatches = 500;

/** Query of `GET /api/v1/meal-plan/matches`: the slot of a day, and how many matches to return */
export const matchesQuerySchema = z.object({ date: calendarDateSchema, slotId: idSchema, limit: z.coerce.number().int().min(1).max(maxMatches).default(50) });
export type MatchesQuery = z.output<typeof matchesQuerySchema>;

/** A recipe the plan's rules allow for a slot */
export interface MealPlanMatch {
  recipe: RecipeSummary;
  /** What it uses up of the days before (see `MealPlanSuggestion`); null when it shares nothing or the plan does not use up ingredients */
  useUp: Omit<MealPlanSuggestion, "recipe"> | null;
}

/** `GET /api/v1/meal-plan/matches` */
export interface MealPlanMatches {
  matches: MealPlanMatch[];
  /** How many there are in all */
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
  /** Set on the three default slots while they keep their name, so clients can show the translated name */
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
  /** Counts up with every change (also fills), for dropping stale responses */
  version: number;
  /** Set when the plan belongs to the user's household */
  household: PlanHousehold | null;
  /** The zone that decides "today" and when the daily fill runs: the user's own, or that of the household's manager */
  timezone: string;
  /** Today in that zone */
  today: string;
  fillDays: number;
  /** Whether the plan shows and goes back to days before today; off by default */
  showPastDays: boolean;
  /** Whether filling prefers recipes that use fresh foods of the days before; on by default */
  useUpIngredients: boolean;
  slots: MealPlanSlot[];
}

export interface EntryRecipe {
  title: string;
  /** Prep plus cooking time in seconds */
  totalTime: number;
  difficulty: number;
  /** What the recipe is written for, the servings the shopping list starts at */
  servings: number;
  hasCover: boolean;
  coverPosition: PicturePosition;
  imageVersion: number;
  /** Ids of the recipe's categories; the placeholder icon of a recipe without a cover comes from them */
  categoryIds: string[];
}

export interface MealPlanEntry {
  id: string;
  date: string;
  slotId: string;
  /** What to show: the recipe's current title while it exists, the title it had when planned otherwise */
  title: string;
  /** Null for a manual text */
  recipeId: string | null;
  /** False when the recipe was deleted or the viewer may not read it (private, or no longer public); then `recipe` is null */
  available: boolean;
  recipe: EntryRecipe | null;
  /** Null: use the recipe's own servings when adding to the shopping list */
  servings: number | null;
  note: string;
  /** `rule` for filled entries: the rule's name as it was then (the rule may be gone) */
  source: { type: EntrySourceType; ruleId: string | null; ruleName: string | null };
  /** `username` is the current one, for the profile link; null for the placeholder of deleted accounts */
  addedBy: { userId: string; displayName: string; username: string | null } | null;
}

export interface MealPlanRule extends RuleInput {
  id: string;
  /** Who created it; "mine" label scope counts this person's labels */
  createdBy: string | null;
  /** Their name; null when they have no account any more */
  createdByName: string | null;
  /** Recipes in the pool that pass the filters, not counting the no-repeat filter (it depends on the date) */
  matchCount: number;
  /** A category or the label of the rule was deleted; with only deleted categories (or a deleted label) nothing matches */
  broken: boolean;
}

/** `GET /api/v1/meal-plan?from=&to=` */
export interface MealPlanView {
  plan: MealPlanInfo;
  from: string;
  to: string;
  entries: MealPlanEntry[];
}

/** Answer of `POST /api/v1/meal-plan/fill` */
export interface MealPlanFillResult extends MealPlanView {
  /** Entries created by this call */
  filled: number;
}

/** A recipe `POST /api/v1/meal-plan/shopping-list` put on the list */
export interface AddedRecipe {
  recipeId: string;
  title: string;
  /** The servings this call added to the list, and the multiplier that makes of the recipe's own servings */
  servings: number;
  amountMultiplier: number;
  ingredientCount: number;
}

/** What `POST /api/v1/meal-plan/shopping-list` did */
export interface PlanToListResult {
  list: ShoppingList;
  added: AddedRecipe[];
  /** Entries left out: manual texts, recipes that are gone or not readable, and entries the list has already (from an earlier range, or because it holds the servings asked for) */
  skipped: { entryId: string; date: string; title: string; reason: "manual" | "unavailable" | "counted" }[];
}

/** `GET`, `POST` and `DELETE /api/v1/meal-plan/calendar-feed` */
export interface CalendarFeed {
  enabled: boolean;
  /** The secret link, set whenever the feed is on. Null when it is off, or when the server's auth secret changed since the link was made (create a new one) */
  url: string | null;
  createdAt: string | null;
}
