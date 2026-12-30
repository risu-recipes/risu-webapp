import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { user } from "./auth";
import { recipes } from "./recipes";

// No household column: a household's history is its present members' events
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

/** Cooked without saving a copy. No FK to the recipe: its server or source may drop it, but it was cooked */
export const cookedElsewhere = sqliteTable(
  "cooked_elsewhere",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    peerKey: text("peer_key").notNull(),
    recipeId: text("recipe_id").notNull(),
    title: text("title").notNull(),
    cookedAt: integer("cooked_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [index("cooked_elsewhere_user_idx").on(table.userId, table.cookedAt)]
);
