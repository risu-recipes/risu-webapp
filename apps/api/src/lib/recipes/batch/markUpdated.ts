import type { Tx } from "../../../db/connection";
import { inArray, sql } from "drizzle-orm";
import { recipes } from "../../../db/schema";

/** As every save does, so an editor opened before finds out (`recipe_changed`): strictly later than before, also within one millisecond */
export function markUpdated(tx: Tx, recipeIds: string[]): void {
  tx.update(recipes).set({ updatedAt: sql`max(${Date.now()}, ${recipes.updatedAt} + 1)` }).where(inArray(recipes.id, recipeIds)).run();
}
