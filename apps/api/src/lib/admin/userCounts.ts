import type { Db } from "../../db/connection";
import { count, inArray } from "drizzle-orm";
import { recipes } from "../../db/schema";

/** Content counts per user for the admin user list. Admins only ever see counts, never the content itself. */
export function recipeCountsByUser(db: Db, userIds: string[]): Map<string, number> {
  const rows = db
    .select({ ownerId: recipes.ownerId, value: count() })
    .from(recipes)
    .where(inArray(recipes.ownerId, userIds))
    .groupBy(recipes.ownerId)
    .all();
  const counts = new Map(rows.map((row) => [row.ownerId, row.value]));
  return new Map(userIds.map((id) => [id, counts.get(id) ?? 0]));
}

export function totalRecipeCount(db: Db): number {
  return db.select({ value: count() }).from(recipes).get()?.value ?? 0;
}
