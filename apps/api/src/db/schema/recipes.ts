import type { RecipeInput } from "@risu/shared/recipe";
import { recipeVisibilities } from "@risu/shared/recipe";
import { index, integer, primaryKey, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { user } from "./auth";

// Ingredients and steps are JSON: they are read and written with the recipe, and the ingredient
// merge for the shopping list works on the parsed list. Full-text search has its own index (lib/recipes/search.ts).
export const recipes = sqliteTable(
  "recipes",
  {
    id: text("id").primaryKey(),
    // No cascade: deleting an account moves its public recipes to the "deleted user" placeholder first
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
    // Set on copies: what they were made from. No foreign keys, a copy outlives its original; the title and
    // owner name are what the original showed when it was last readable
    basedOnRecipeId: text("based_on_recipe_id"),
    basedOnOwnerId: text("based_on_owner_id"),
    basedOnTitle: text("based_on_title"),
    basedOnOwnerName: text("based_on_owner_name"),
    // The key of the server the original is on, for a copy of a recipe from a community; null for one from this server
    basedOnPeerKey: text("based_on_peer_key"),
    // What the client called this recipe when it created it (`recipeCreateSchema`): a repeated try is recognised by it.
    // Null for copies, imports, and once the recipe has another owner; never shown to anybody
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

// A reference to someone else's public recipe. No foreign key on the recipe: the entry outlives it and
// shows the snapshot ("no longer available") when the owner deletes it or makes it private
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
    // Set when the recipe is deleted, so the entry can tell that apart from a recipe that is only private now
    recipeDeletedAt: integer("recipe_deleted_at", { mode: "timestamp_ms" }),
  },
  (table) => [primaryKey({ columns: [table.userId, table.recipeId] }), index("saved_recipes_recipe_idx").on(table.recipeId)]
);

// "Please make this public again", asked by someone who saved the recipe; the owner gets a notification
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
