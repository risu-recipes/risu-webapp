import type { Food } from "@risu/shared/foods/foodData";
import { foodContents } from "@risu/shared/foods/contents";
import { index, integer, primaryKey, real, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { user } from "./auth";
import { ownerTypes } from "./households";
import { recipes } from "./recipes";

/** Admin changes and additions to lib/foods/data/foods.json; a row wins over the file */
export const foods = sqliteTable("foods", {
  id: text("id").primaryKey(),
  kind: text("kind", { enum: ["builtIn", "own"] }).notNull(),
  /** null for a built-in food only marked deleted */
  data: text("data", { mode: "json" }).$type<Food>(),
  /** Built-in foods are only marked, so they can be restored */
  deleted: integer("deleted", { mode: "boolean" }).notNull().default(false),
  createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export type FoodRow = typeof foods.$inferSelect;

/** Grams are null when the amounts do not give a weight. Rebuilt when a recipe is saved or the food list changes */
export const recipeFoods = sqliteTable(
  "recipe_foods",
  {
    recipeId: text("recipe_id")
      .notNull()
      .references(() => recipes.id, { onDelete: "cascade" }),
    foodId: text("food_id").notNull(),
    grams: real("grams"),
    /** Only small measures or no amounts ("to taste"), so matching ignores it */
    small: integer("small", { mode: "boolean" }).notNull().default(false),
  },
  (table) => [primaryKey({ columns: [table.recipeId, table.foodId] }), index("recipe_foods_food_idx").on(table.foodId)]
);

/** Allergens and animal products of a recipe by its ingredients. Rebuilt together with `recipe_foods` */
export const recipeContents = sqliteTable(
  "recipe_contents",
  {
    recipeId: text("recipe_id")
      .notNull()
      .references(() => recipes.id, { onDelete: "cascade" }),
    content: text("content", { enum: foodContents }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.recipeId, table.content] })]
);

/** Names an admin hid from the "Not matched yet" list, stored in folded form */
export const ignoredFoodNames = sqliteTable("ignored_food_names", {
  name: text("name").primaryKey(),
  label: text("label").notNull(),
  createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

/** Pantry basics of a user or household (no FK: deletion code removes rows). No row means default staples */
export const staples = sqliteTable(
  "staples",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    ownerType: text("owner_type", { enum: ownerTypes }).notNull(),
    ownerId: text("owner_id").notNull(),
    foodIds: text("food_ids", { mode: "json" }).$type<string[]>().notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => [uniqueIndex("staples_owner_unique").on(table.ownerType, table.ownerId)]
);
