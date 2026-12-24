import type { MealSlot } from "@risu/shared/category";
import type { EntrySourceType, RuleLabelScope } from "@risu/shared/mealPlan";
import { defaultFillDays, entrySourceTypes, ruleLabelScopes } from "@risu/shared/mealPlan";
import { sql } from "drizzle-orm";
import { index, integer, real, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { user } from "./auth";

export const mealPlanOwnerTypes = ["user", "household"] as const;
export type MealPlanOwnerType = (typeof mealPlanOwnerTypes)[number];

// Like shopping lists the owner is a user or a household, so ownerId has no foreign key: account deletion and
// household removal delete the plan themselves. A user's own plan stays untouched while they are in a household.
export const mealPlans = sqliteTable(
  "meal_plans",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    ownerType: text("owner_type", { enum: mealPlanOwnerTypes }).notNull(),
    ownerId: text("owner_id").notNull(),
    fillDays: integer("fill_days").notNull().default(defaultFillDays),
    showPastDays: integer("show_past_days", { mode: "boolean" }).notNull().default(false),
    /** Filling prefers recipes that use fresh foods of the days before */
    useUpIngredients: integer("use_up_ingredients", { mode: "boolean" }).notNull().default(true),
    /** The plan's local date of the last daily fill, so the job runs once per day and zone */
    lastFilledOn: text("last_filled_on"),
    /** Counts up with every change, so clients can drop stale responses */
    version: integer("version").notNull().default(0),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => [uniqueIndex("meal_plans_owner_unique").on(table.ownerType, table.ownerId)]
);

export const mealPlanSlots = sqliteTable(
  "meal_plan_slots",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    planId: text("plan_id")
      .notNull()
      .references(() => mealPlans.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    key: text("key").$type<MealSlot>(),
    position: integer("position").notNull(),
  },
  (table) => [index("meal_plan_slots_plan_idx").on(table.planId)]
);

// Category, label and slot ids are JSON lists: a rule reads and writes them as one, and a deleted category or
// label must leave the rule behind (flagged), not delete or silently widen it
export const mealPlanRules = sqliteTable(
  "meal_plan_rules",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    planId: text("plan_id")
      .notNull()
      .references(() => mealPlans.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    slotIds: text("slot_ids", { mode: "json" }).$type<string[]>().notNull(),
    weekdays: text("weekdays", { mode: "json" }).$type<number[]>().notNull(),
    categoryIds: text("category_ids", { mode: "json" }).$type<string[]>().notNull(),
    labelId: text("label_id"),
    labelScope: text("label_scope", { enum: ruleLabelScopes }).$type<RuleLabelScope>().notNull(),
    maxTotalMinutes: integer("max_total_minutes"),
    maxDifficulty: integer("max_difficulty"),
    noRepeatDays: integer("no_repeat_days"),
    notCookedDays: integer("not_cooked_days"),
    /** No foreign key: the rule outlives its creator's account (their label scope then matches nothing) */
    createdBy: text("created_by"),
    position: integer("position").notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => [index("meal_plan_rules_plan_idx").on(table.planId)]
);

// One row per date and slot. `recipeId` has no foreign key: the entry outlives the recipe and shows its title.
// `cleared` marks a slot someone emptied on purpose, which rules do not refill; it holds no recipe and no text.
export const mealPlanEntries = sqliteTable(
  "meal_plan_entries",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    planId: text("plan_id")
      .notNull()
      .references(() => mealPlans.id, { onDelete: "cascade" }),
    /** `YYYY-MM-DD` in the plan's time zone */
    date: text("date").notNull(),
    slotId: text("slot_id")
      .notNull()
      .references(() => mealPlanSlots.id, { onDelete: "cascade" }),
    cleared: integer("cleared", { mode: "boolean" }).notNull().default(false),
    recipeId: text("recipe_id"),
    /** The recipe's title when planned, or the manual text */
    title: text("title").notNull().default(""),
    servings: real("servings"),
    note: text("note").notNull().default(""),
    sourceType: text("source_type", { enum: entrySourceTypes }).$type<EntrySourceType>().notNull(),
    ruleId: text("rule_id"),
    ruleName: text("rule_name"),
    addedBy: text("added_by"),
    /** Someone changed a rule's pick (servings, note) or moved it, so regenerating keeps it */
    touched: integer("touched", { mode: "boolean" }).notNull().default(false),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
    /** Last change, so calendar apps see an event changed (DTSTAMP, SEQUENCE) */
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`0`)
      .$defaultFn(() => new Date())
      .$onUpdate(() => new Date()),
  },
  (table) => [uniqueIndex("meal_plan_entries_slot_unique").on(table.planId, table.date, table.slotId), index("meal_plan_entries_recipe_idx").on(table.recipeId)]
);

export type MealPlanRow = typeof mealPlans.$inferSelect;
export type MealPlanSlotRow = typeof mealPlanSlots.$inferSelect;
export type MealPlanRuleRow = typeof mealPlanRules.$inferSelect;
export type MealPlanEntryRow = typeof mealPlanEntries.$inferSelect;

// One secret feed link per user, not per plan: the feed shows the plan the user currently sees. The token is
// stored encrypted (key derived from the auth secret) so the link can be shown again, plus a hash for the lookup.
export const calendarFeeds = sqliteTable(
  "calendar_feeds",
  {
    userId: text("user_id")
      .primaryKey()
      .references(() => user.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    /** AES-256-GCM of the token, see lib/mealPlan/feedToken.ts */
    tokenCipher: text("token_cipher").notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => [uniqueIndex("calendar_feeds_token_hash_unique").on(table.tokenHash)]
);

export type CalendarFeedRow = typeof calendarFeeds.$inferSelect;
