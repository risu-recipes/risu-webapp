import { collectionVisibilities } from "@risu/shared/collection";
import { index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { user } from "./auth";
import { recipes } from "./recipes";

// Curation, not content: deleting the account deletes its collections
export const collections = sqliteTable(
  "collections",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    ownerId: text("owner_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description").notNull(),
    visibility: text("visibility", { enum: collectionVisibilities }).notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => [index("collections_owner_idx").on(table.ownerId), index("collections_visibility_idx").on(table.visibility)]
);

export type CollectionRow = typeof collections.$inferSelect;

// Deleting the recipe removes its entries
export const collectionRecipes = sqliteTable(
  "collection_recipes",
  {
    collectionId: text("collection_id")
      .notNull()
      .references(() => collections.id, { onDelete: "cascade" }),
    recipeId: text("recipe_id")
      .notNull()
      .references(() => recipes.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    addedAt: integer("added_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => [primaryKey({ columns: [table.collectionId, table.recipeId] }), index("collection_recipes_recipe_idx").on(table.recipeId)]
);

// A reference to someone else's public collection, like saved recipes: no foreign key on the collection, the
// entry outlives it and shows the snapshot when it is deleted or made private
export const savedCollections = sqliteTable(
  "saved_collections",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    collectionId: text("collection_id").notNull(),
    ownerId: text("owner_id").notNull(),
    name: text("name").notNull(),
    ownerName: text("owner_name").notNull(),
    savedAt: integer("saved_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => [primaryKey({ columns: [table.userId, table.collectionId] }), index("saved_collections_collection_idx").on(table.collectionId)]
);

export type SavedCollectionRow = typeof savedCollections.$inferSelect;
