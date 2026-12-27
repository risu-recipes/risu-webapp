import { sql } from "drizzle-orm";
import { sqliteTable, text } from "drizzle-orm/sqlite-core";
import { categoryAliases } from "../categories/defaultCategories";

/**
 * The FTS5 index (title, description, ingredient names, category names). It is created and kept in sync by triggers in the
 * migration, so it stays right for every write path; declared here only so queries can name it, and kept out
 * of the schema folder because drizzle-kit would try to create it as a plain table. The triggers find a
 * recipe's row through `recipe_search_rows` (recipe id to row number): the index itself can only be asked
 * for a recipe id by reading every row, which made each change and delete as slow as the instance is large.
 * A migration that builds `categories` or `recipe_categories` again has to drop their triggers for it first.
 */
export const recipeSearch = sqliteTable("recipe_search", {
  recipeId: text("recipe_id").notNull(),
});

/** What a hit in the title, the description, the ingredients and the categories is worth: many recipes share a category, so it must not come before a title with the word */
const columnWeights = sql.raw("1, 1, 1, 0.1");

/** How well a recipe matches, the best one lowest. The first weight is for the recipe id, which is not searched */
export const recipeRank = sql`bm25(${recipeSearch}, 0, ${columnWeights})`;

/** The FTS5 index over the recipes of other servers, kept in step by triggers like `recipe_search`; its row numbers are the ids of `peer_recipes` */
export const peerRecipeSearch = sqliteTable("peer_recipe_search", { rowid: text("rowid") });

/** On the same scale as `recipeRank`, as both are sorted as one list */
export const peerRecipeRank = sql`bm25(${peerRecipeSearch}, ${columnWeights})`;

const maxWords = 8;

/**
 * An FTS5 match expression for what a user typed: every word must match (the last one as a prefix, for
 * as-you-type search). The name of a default category also finds that category in the other languages, as another
 * server, or this one, may have it in one the person does not use. Quotes and operators in the input are just dropped, so any text is safe. Null when
 * there is nothing to search for.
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
