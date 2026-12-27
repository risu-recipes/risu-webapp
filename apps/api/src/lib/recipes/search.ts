import { sql } from "drizzle-orm";
import { sqliteTable, text } from "drizzle-orm/sqlite-core";
import { categoryAliases } from "../categories/defaultCategories";

/**
 * Kept in sync by migration triggers; outside the schema folder so drizzle-kit does not create it. Triggers look
 * rows up in `recipe_search_rows`; a migration rebuilding `categories` or `recipe_categories` must drop theirs first.
 */
export const recipeSearch = sqliteTable("recipe_search", {
  recipeId: text("recipe_id").notNull(),
});

/** Many recipes share a category, so it must not outrank a title with the word */
const columnWeights = sql.raw("1, 1, 1, 0.1");

/** Lower is better. The first weight is the unsearched recipe id */
export const recipeRank = sql`bm25(${recipeSearch}, 0, ${columnWeights})`;

/** Other servers' recipes, synced by triggers; row numbers are `peer_recipes` ids */
export const peerRecipeSearch = sqliteTable("peer_recipe_search", { rowid: text("rowid") });

/** On the same scale as `recipeRank`, as both are sorted as one list */
export const peerRecipeRank = sql`bm25(${peerRecipeSearch}, ${columnWeights})`;

const maxWords = 8;

/**
 * All words must match, the last as a prefix. Default category names match in all languages. Operators are
 * dropped, so any text is safe.
 */
export function matchQueryOf(text: string | undefined): string | null {
  const words = (text ?? "").normalize("NFC").match(/[\p{L}\p{N}]+/gu)?.slice(0, maxWords) ?? [];
  if (words.length === 0) {
    return null;
  }
  return words.map((word, index) => {
    const typed = `"${word}"${index === words.length - 1 ? "*" : ""}`;
    const translated = categoryAliases(word).filter((name) => name !== word.toLowerCase()).map((name) => `categories : "${name}"`);
    return translated.length > 0 ? `(${[typed, ...translated].join(" OR ")})` : typed;
  }).join(" AND ");
}
