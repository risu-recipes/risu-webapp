import type { CategoryIconId, TintId } from "@risu/shared/visuals";
import { sql } from "drizzle-orm";
import { index, integer, primaryKey, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { recipes } from "./recipes";

export const categories = sqliteTable(
  "categories",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    name: text("name").notNull(),
    icon: text("icon").$type<CategoryIconId>().notNull(),
    tint: text("tint").$type<TintId>(),
    /** Percent of daily intake per meal (1 to 100); null if not a meal */
    mealShare: integer("meal_share"),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  // SQLite's lower() folds only ASCII; the lib checks the rest
  (table) => [uniqueIndex("categories_name_unique").on(sql`lower(${table.name})`)]
);

export const recipeCategories = sqliteTable(
  "recipe_categories",
  {
    recipeId: text("recipe_id")
      .notNull()
      .references(() => recipes.id, { onDelete: "cascade" }),
    categoryId: text("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "cascade" }),
  },
  (table) => [primaryKey({ columns: [table.recipeId, table.categoryId] }), index("recipe_categories_category_idx").on(table.categoryId)]
);

export type CategoryRow = typeof categories.$inferSelect;
