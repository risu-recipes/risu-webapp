import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { user } from "./auth";
import { recipes } from "./recipes";

// "Cooked it" history. No household here: what counts for one is what its present members cooked.
export const cookedEvents = sqliteTable(
  "cooked_events",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    recipeId: text("recipe_id")
      .notNull()
      .references(() => recipes.id, { onDelete: "cascade" }),
    cookedAt: integer("cooked_at", { mode: "timestamp_ms" }).notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => [index("cooked_events_recipe_idx").on(table.recipeId, table.cookedAt), index("cooked_events_user_idx").on(table.userId)]
);
