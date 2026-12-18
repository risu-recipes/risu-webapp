import type { DefaultLabelKey } from "@risu/shared/label";
import type { LabelIconId, TintId } from "@risu/shared/visuals";
import { index, integer, primaryKey, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { user } from "./auth";
import { recipes } from "./recipes";

export const labels = sqliteTable(
  "labels",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    // Set on the default labels only, so a later language change can translate the ones nobody renamed
    key: text("key").$type<DefaultLabelKey>(),
    text: text("text").notNull(),
    color: text("color").$type<TintId>().notNull(),
    icon: text("icon").$type<LabelIconId>().notNull(),
    position: integer("position").notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => [uniqueIndex("labels_key_unique").on(table.key)]
);

// Personal: a row says that this user put this label on this recipe, nobody else sees it
export const userRecipeLabels = sqliteTable(
  "user_recipe_labels",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    recipeId: text("recipe_id")
      .notNull()
      .references(() => recipes.id, { onDelete: "cascade" }),
    labelId: text("label_id")
      .notNull()
      .references(() => labels.id, { onDelete: "cascade" }),
  },
  (table) => [primaryKey({ columns: [table.userId, table.recipeId, table.labelId] }), index("user_recipe_labels_recipe_idx").on(table.recipeId), index("user_recipe_labels_label_idx").on(table.labelId)]
);

export type LabelRow = typeof labels.$inferSelect;
