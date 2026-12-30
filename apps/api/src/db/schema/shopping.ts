import type { RecipeInput } from "@risu/shared/recipe";
import { sql } from "drizzle-orm";
import { index, integer, real, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { ownerTypes } from "./households";
import { recipes } from "./recipes";

// No ownerId FK (user or household): deletion code removes lists. A user's own list survives joining a household
export const shoppingLists = sqliteTable(
  "shopping_lists",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    ownerType: text("owner_type", { enum: ownerTypes }).notNull(),
    ownerId: text("owner_id").notNull(),
    /** Lets clients drop stale responses */
    version: integer("version").notNull().default(0),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => [uniqueIndex("shopping_lists_owner_unique").on(table.ownerType, table.ownerId)]
);

// Snapshot: unaffected by later recipe changes or deletion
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
    /** Instead of `recipeId` for recipes from elsewhere, see `recipeRef` */
    outsideRef: text("outside_ref"),
    recipeTitle: text("recipe_title").notNull(),
    amountMultiplier: real("amount_multiplier").notNull(),
    amountsTo: text("amounts_to", { mode: "json" }).$type<RecipeInput["amountsTo"]>().notNull(),
    position: integer("position").notNull(),
    /** The meal plan entries already counted, so adding an overlapping range does not count them twice */
    planEntryIds: text("plan_entry_ids", { mode: "json" }).$type<string[]>().notNull().default(sql`'[]'`),
    /** Partly added ("Add 2 missing"): a later full add or merge adds the rest */
    partial: integer("partial", { mode: "boolean" }).notNull().default(false),
    addedAt: integer("added_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => [index("shopping_list_recipes_list_idx").on(table.listId)]
);

// Base amounts: shown = amount * multiplier when `scales`
export const shoppingListItems = sqliteTable(
  "shopping_list_items",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    listId: text("list_id")
      .notNull()
      .references(() => shoppingLists.id, { onDelete: "cascade" }),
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
