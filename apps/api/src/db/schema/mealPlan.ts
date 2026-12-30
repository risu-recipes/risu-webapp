import type { MealSlot } from "@risu/shared/category";
import type { FoodContent } from "@risu/shared/foods/contents";
import type { EntrySourceType, RuleLabelScope } from "@risu/shared/mealPlan";
import type { PeerRecipe } from "@risu/shared/peer";
import type { SourcePictures } from "./sources";
import { diets } from "@risu/shared/foods/contents";
import { defaultFillDays, entrySourceTypes, ruleLabelScopes } from "@risu/shared/mealPlan";
import { sql } from "drizzle-orm";
import { index, integer, real, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { user } from "./auth";
import { ownerTypes } from "./households";

// No ownerId FK (user or household): deletion code removes plans. A user's own plan survives joining a household
export const mealPlans = sqliteTable(
  "meal_plans",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    ownerType: text("owner_type", { enum: ownerTypes }).notNull(),
    ownerId: text("owner_id").notNull(),
    fillDays: integer("fill_days").notNull().default(defaultFillDays),
    /** Filling prefers recipes that use fresh foods of the days before */
    useUpIngredients: integer("use_up_ingredients", { mode: "boolean" }).notNull().default(true),
    /** Local date of the last daily fill, so it runs once per day */
    lastFilledOn: text("last_filled_on"),
    /** Lets clients drop stale responses */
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

// JSON id lists: a deleted category or label stays in the rule (flagged), so it is not silently widened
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
    diet: text("diet", { enum: diets }),
    avoids: text("avoids", { mode: "json" }).$type<FoodContent[]>().notNull().default([]),
    ignoreDietaryNeeds: integer("ignore_dietary_needs", { mode: "boolean" }).notNull().default(false),
    includeDiscover: integer("include_discover", { mode: "boolean" }).notNull().default(false),
    /** No FK: the rule outlives its creator (their labels then match nothing) */
    createdBy: text("created_by"),
    position: integer("position").notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => [index("meal_plan_rules_plan_idx").on(table.planId)]
);

/**
 * Whole copies of planned recipes from elsewhere, so the plan does not depend on their server or source. Each is
 * kept once per plan, until no entry has it any more (`markPlanChanged`)
 */
export const plannedRecipes = sqliteTable(
  "planned_recipes",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    planId: text("plan_id")
      .notNull()
      .references(() => mealPlans.id, { onDelete: "cascade" }),
    /** No FK: the server or source may be gone */
    peerKey: text("peer_key").notNull(),
    recipeId: text("recipe_id").notNull(),
    /** For when it is gone */
    peerName: text("peer_name").notNull(),
    recipe: text("recipe", { mode: "json" }).$type<PeerRecipe>().notNull(),
    /** Null for other servers, which are asked by recipe id */
    pictures: text("pictures", { mode: "json" }).$type<SourcePictures>(),
    originalUrl: text("original_url"),
  },
  (table) => [uniqueIndex("planned_recipes_plan_recipe_unique").on(table.planId, table.peerKey, table.recipeId)]
);

export type PlannedRecipeRow = typeof plannedRecipes.$inferSelect;

// No recipeId FK: the entry outlives the recipe. `cleared`: emptied on purpose, rules do not refill it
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
    /** Instead of `recipeId` for recipes from elsewhere */
    plannedRecipeId: text("planned_recipe_id").references(() => plannedRecipes.id),
    /** Recipe title when planned, or manual text */
    title: text("title").notNull().default(""),
    servings: real("servings"),
    note: text("note").notNull().default(""),
    sourceType: text("source_type", { enum: entrySourceTypes }).$type<EntrySourceType>().notNull(),
    ruleId: text("rule_id"),
    ruleName: text("rule_name"),
    addedBy: text("added_by"),
    /** Edited or moved rule picks survive regenerating */
    touched: integer("touched", { mode: "boolean" }).notNull().default(false),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
    /** For DTSTAMP and SEQUENCE in calendar feeds */
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`0`)
      .$defaultFn(() => new Date())
      .$onUpdate(() => new Date()),
  },
  (table) => [uniqueIndex("meal_plan_entries_slot_unique").on(table.planId, table.date, table.slotId), index("meal_plan_entries_recipe_idx").on(table.recipeId), index("meal_plan_entries_planned_recipe_idx").on(table.plannedRecipeId)]
);

export type MealPlanRow = typeof mealPlans.$inferSelect;
export type MealPlanSlotRow = typeof mealPlanSlots.$inferSelect;
export type MealPlanRuleRow = typeof mealPlanRules.$inferSelect;
export type MealPlanEntryRow = typeof mealPlanEntries.$inferSelect;

// One link per user, showing their current plan. Token encrypted (key from the auth secret) to show again, hashed for
// lookup
export const calendarFeeds = sqliteTable(
  "calendar_feeds",
  {
    userId: text("user_id")
      .primaryKey()
      .references(() => user.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    /** AES-256-GCM of the token, see lib/crypto/encryption.ts */
    tokenCipher: text("token_cipher").notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => [uniqueIndex("calendar_feeds_token_hash_unique").on(table.tokenHash)]
);
