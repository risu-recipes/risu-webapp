import type { PeerRecipe } from "@risu/shared/peer";
import type { SourceKind, SourceProblem } from "@risu/shared/source";
import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { peerRecipes, peers } from "./communities";

/**
 * Places outside Risu whose recipes show in Discover. Name, last update and list data are in `peers` and
 * `peer_recipes`, like those of other servers, so Discover searches all alike
 */
export const recipeSources = sqliteTable("recipe_sources", {
  /** Made from kind and address, so a source added again is the same one to recipes copied from it */
  key: text("key")
    .primaryKey()
    .references(() => peers.key, { onDelete: "cascade" }),
  kind: text("kind").$type<SourceKind>().notNull(),
  address: text("address"),
  /** AES-256-GCM, see lib/crypto/encryption.ts */
  apiKeyCipher: text("api_key_cipher"),
  isShown: integer("is_shown", { mode: "boolean" }).notNull().default(true),
  /** Last try, whether it worked or not; null when it is due */
  triedAt: integer("tried_at", { mode: "timestamp_ms" }),
  problem: text("problem").$type<SourceProblem>(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export type RecipeSourceRow = typeof recipeSources.$inferSelect;

/** Addresses at the source */
export interface SourcePictures {
  cover: string | null;
  coverThumb: string | null;
  /** By step id */
  steps: Record<string, string>;
}

/** The whole recipe, kept here so that rules and diets work without asking the source */
export const sourceRecipes = sqliteTable("source_recipes", {
  id: integer("id")
    .primaryKey()
    .references(() => peerRecipes.id, { onDelete: "cascade" }),
  recipe: text("recipe", { mode: "json" }).$type<PeerRecipe>().notNull(),
  pictures: text("pictures", { mode: "json" }).$type<SourcePictures>().notNull(),
  originalUrl: text("original_url"),
});
