import type { RecipeInput } from "@risu/shared/recipe";
import { sql } from "drizzle-orm";
import { index, integer, real, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { recipes } from "./recipes";

export const shoppingListOwnerTypes = ["user", "household"] as const;
export type ShoppingListOwnerType = (typeof shoppingListOwnerTypes)[number];

// The owner is a user or a household, so ownerId has no foreign key: account deletion and household
// removal delete the list themselves. A user's own list stays untouched while they are in a household.
export const shoppingLists = sqliteTable(
  "shopping_lists",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    ownerType: text("owner_type", { enum: shoppingListOwnerTypes }).notNull(),
    ownerId: text("owner_id").notNull(),
    /** Counts up with every change, so clients can drop stale responses */
    version: integer("version").notNull().default(0),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => [uniqueIndex("shopping_lists_owner_unique").on(table.ownerType, table.ownerId)]
);

// A recipe on the list is a snapshot: later changes to the recipe do not touch it, and it survives the recipe
export const shoppingListRecipes = sqliteTable(
  "shopping_list_recipes",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    listId: text("list_id")
      .notNull()
      .references(() => shoppingLists.id, { onDelete: "cascade" }),
    recipeId: text("recipe_id").references(() => recipes.id, { onDelete: "set null" }),
    recipeTitle: text("recipe_title").notNull(),
    amountMultiplier: real("amount_multiplier").notNull(),
    amountsTo: text("amounts_to", { mode: "json" }).$type<RecipeInput["amountsTo"]>().notNull(),
    position: integer("position").notNull(),
    /** The meal plan entries this group was counted from, so adding an overlapping range does not count them twice */
    planEntryIds: text("plan_entry_ids", { mode: "json" }).$type<string[]>().notNull().default(sql`'[]'`),
    /** Only some of the recipe's lines were added ("Add 2 missing"): a later full add or merge adds the rest */
    partial: integer("partial", { mode: "boolean" }).notNull().default(false),
    addedAt: integer("added_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => [index("shopping_list_recipes_list_idx").on(table.listId)]
);

// Amounts are the base amounts of the recipe: shown amount = amount * multiplier when `scales`
export const shoppingListItems = sqliteTable(
  "shopping_list_items",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    listId: text("list_id")
      .notNull()
      .references(() => shoppingLists.id, { onDelete: "cascade" }),
    /** Null for items typed in by hand */
    listRecipeId: text("list_recipe_id").references(() => shoppingListRecipes.id, { onDelete: "cascade" }),
    ingredientId: text("ingredient_id"),
    name: text("name").notNull(),
    amount: real("amount"),
    unit: text("unit").notNull(),
    scales: integer("scales", { mode: "boolean" }).notNull(),
    checked: integer("checked", { mode: "boolean" }).notNull(),
    position: integer("position").notNull(),
  },
  (table) => [index("shopping_list_items_list_idx").on(table.listId), index("shopping_list_items_recipe_idx").on(table.listRecipeId)]
);

export type ShoppingListRow = typeof shoppingLists.$inferSelect;
export type ShoppingListRecipeRow = typeof shoppingListRecipes.$inferSelect;
export type ShoppingListItemRow = typeof shoppingListItems.$inferSelect;
