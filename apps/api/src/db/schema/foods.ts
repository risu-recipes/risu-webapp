import type { Food } from "@risu/shared/foods/foodData";
import { index, integer, primaryKey, real, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { user } from "./auth";
import { recipes } from "./recipes";

/**
 * What admins changed in the built-in food list (lib/foods/data/foods.json) and the foods they added. The app lays
 * these over the file when it reads the list: a row wins over the file's version of the same food.
 */
export const foods = sqliteTable("foods", {
  id: text("id").primaryKey(),
  /** `builtIn`: a food of the file; `own`: one an admin added */
  kind: text("kind", { enum: ["builtIn", "own"] }).notNull(),
  /** The admin's version of the food; null for a built-in food that is only marked deleted */
  data: text("data", { mode: "json" }).$type<Food>(),
  /** Gone from matching and lists; built-in foods are only marked, so they can come back */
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

/**
 * The foods each recipe uses, with their grams when the amounts tell (null otherwise). Rebuilt from the
 * ingredients whenever a recipe is saved or the food list changes; for finding recipes by what is at home.
 */
export const recipeFoods = sqliteTable(
  "recipe_foods",
  {
    recipeId: text("recipe_id")
      .notNull()
      .references(() => recipes.id, { onDelete: "cascade" }),
    foodId: text("food_id").notNull(),
    grams: real("grams"),
  },
  (table) => [primaryKey({ columns: [table.recipeId, table.foodId] }), index("recipe_foods_food_idx").on(table.foodId)]
);

/** Ingredient names an admin does not want on the "Not matched yet" list, by their folded form */
export const ignoredFoodNames = sqliteTable("ignored_food_names", {
  name: text("name").primaryKey(),
  /** The name as it was shown when it was ignored */
  label: text("label").notNull(),
  createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});
