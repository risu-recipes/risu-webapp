import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { user } from "./auth";
import { recipes } from "./recipes";

// "Cooked it" history. householdId is the household the user was in at the time, so meal plan rules
// can later count what a household cooked even after someone left.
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
    householdId: text("household_id"),
    cookedAt: integer("cooked_at", { mode: "timestamp_ms" }).notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => [index("cooked_events_recipe_idx").on(table.recipeId, table.cookedAt), index("cooked_events_user_idx").on(table.userId)]
);

export type CookedEventRow = typeof cookedEvents.$inferSelect;
