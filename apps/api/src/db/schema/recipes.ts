import type { RecipeInput } from "@risu/shared/recipe";
import { recipeVisibilities } from "@risu/shared/recipe";
import { index, integer, primaryKey, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { user } from "./auth";

// Ingredients and steps are JSON, read and written with the recipe. Search has its own index (search.ts)
export const recipes = sqliteTable(
  "recipes",
  {
    id: text("id").primaryKey(),
    // No cascade: public recipes move to the "deleted user" first
    ownerId: text("owner_id")
      .notNull()
      .references(() => user.id),
    title: text("title").notNull(),
    description: text("description").notNull(),
    language: text("language").notNull(),
    visibility: text("visibility", { enum: recipeVisibilities }).notNull(),
    difficulty: integer("difficulty").notNull(),
    /** The owner's own rating, 1 to 5 */
    rating: integer("rating"),
    prepTime: integer("prep_time").notNull(),
    cookingTime: integer("cooking_time").notNull(),
    amountsTo: text("amounts_to", { mode: "json" }).$type<RecipeInput["amountsTo"]>().notNull(),
    ingredientCategories: text("ingredient_categories", { mode: "json" }).$type<RecipeInput["ingredientCategories"]>().notNull(),
    stepCategories: text("step_categories", { mode: "json" }).$type<RecipeInput["stepCategories"]>().notNull(),
    note: text("note").notNull(),
    sources: text("sources", { mode: "json" }).$type<RecipeInput["sources"]>().notNull(),
    // No FKs, a copy outlives its original; title and owner name are as last readable
    basedOnRecipeId: text("based_on_recipe_id"),
    basedOnOwnerId: text("based_on_owner_id"),
    basedOnTitle: text("based_on_title"),
    basedOnOwnerName: text("based_on_owner_name"),
    // Community copies only; null for local originals
    basedOnPeerKey: text("based_on_peer_key"),
    // Recognises a repeated create; null for copies, imports and after an owner change. Never shown
    createId: text("create_id"),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => [index("recipes_owner_idx").on(table.ownerId), index("recipes_visibility_idx").on(table.visibility), uniqueIndex("recipes_owner_create_id_idx").on(table.ownerId, table.createId)]
);

export type RecipeRow = typeof recipes.$inferSelect;

// No FK: the entry outlives the recipe and shows the snapshot when deleted or private
export const savedRecipes = sqliteTable(
  "saved_recipes",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    recipeId: text("recipe_id").notNull(),
    ownerId: text("owner_id").notNull(),
    title: text("title").notNull(),
    ownerName: text("owner_name").notNull(),
    savedAt: integer("saved_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
    // Distinguishes deleted from merely private
    recipeDeletedAt: integer("recipe_deleted_at", { mode: "timestamp_ms" }),
  },
  (table) => [primaryKey({ columns: [table.userId, table.recipeId] }), index("saved_recipes_recipe_idx").on(table.recipeId)]
);

// A saver asks the owner to make the recipe public again
export const publicRequests = sqliteTable(
  "public_requests",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    recipeId: text("recipe_id").notNull(),
    ownerId: text("owner_id").notNull(),
    requestedAt: integer("requested_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => [index("public_requests_user_recipe_idx").on(table.userId, table.recipeId)]
);

export type SavedRecipeRow = typeof savedRecipes.$inferSelect;
