import { sqliteTable, text } from "drizzle-orm/sqlite-core";

/**
 * The FTS5 index (title, description, ingredient names). It is created and kept in sync by triggers in the
 * migration, so it stays right for every write path; declared here only so queries can name it, and kept out
 * of the schema folder because drizzle-kit would try to create it as a plain table. The triggers find a
 * recipe's row through `recipe_search_rows` (recipe id to row number): the index itself can only be asked
 * for a recipe id by reading every row, which made each change and delete as slow as the instance is large.
 */
export const recipeSearch = sqliteTable("recipe_search", {
  recipeId: text("recipe_id").notNull(),
});

const maxWords = 8;

/**
 * An FTS5 match expression for what a user typed: every word must match (the last one as a prefix, for
 * as-you-type search). Quotes and operators in the input are just dropped, so any text is safe. Null when
 * there is nothing to search for.
 */
export function matchQueryOf(text: string | undefined): string | null {
  const words = (text ?? "").match(/[\p{L}\p{N}]+/gu)?.slice(0, maxWords) ?? [];
  if (words.length === 0) {
    return null;
  }
  return words.map((word, index) => `"${word}"${index === words.length - 1 ? "*" : ""}`).join(" ");
}
