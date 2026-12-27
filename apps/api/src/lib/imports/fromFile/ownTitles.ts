import type { DbCtx } from "../../../context";
import { eq } from "drizzle-orm";
import { recipes } from "../../../db/schema";

/** Ignores case and outer spaces */
export const titleKey = (title: string) => title.trim().toLowerCase();

export function ownTitles(ctx: DbCtx, userId: string): Map<string, string> {
  const rows = ctx.db.select({ id: recipes.id, title: recipes.title }).from(recipes).where(eq(recipes.ownerId, userId)).all();
  return new Map(rows.map((row) => [titleKey(row.title), row.id]));
}
