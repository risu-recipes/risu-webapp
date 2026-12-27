import type { Tx } from "../../../db/connection";
import { inArray, sql } from "drizzle-orm";
import { recipes } from "../../../db/schema";

/** Strictly later even within one millisecond, so open editors get `recipe_changed` */
export function markUpdated(tx: Tx, recipeIds: string[]): void {
  tx.update(recipes).set({ updatedAt: sql`max(${Date.now()}, ${recipes.updatedAt} + 1)` }).where(inArray(recipes.id, recipeIds)).run();
}
