import { index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { user } from "./auth";
import { recipes } from "./recipes";

// The user index serves the account-deletion cascade. Private recipes keep ratings, they just do not count
export const recipeRatings = sqliteTable(
  "recipe_ratings",
  {
    recipeId: text("recipe_id")
      .notNull()
      .references(() => recipes.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    stars: integer("stars").notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => [primaryKey({ columns: [table.recipeId, table.userId] }), index("recipe_ratings_user_idx").on(table.userId)]
);
