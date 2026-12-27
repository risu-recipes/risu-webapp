import type { SQL, SQLWrapper } from "drizzle-orm";
import { sql } from "drizzle-orm";
import { escapeLike } from "./escapeLike";

/** Whether the column contains the text, in any case. SQLite's `lower()` folds only ASCII, so letters like "Ä" are folded here */
export function containsText(column: SQLWrapper, text: string): SQL {
  const wanted = text.toLowerCase();
  let folded = sql`lower(${column})`;
  for (const letter of new Set(wanted)) {
    const capital = letter.toUpperCase();
    if (letter > "\u007F" && capital !== letter) {
      folded = sql`replace(${folded}, ${capital}, ${letter})`;
    }
  }
  return sql`${folded} like ${`%${escapeLike(wanted)}%`} escape '\\'`;
}
