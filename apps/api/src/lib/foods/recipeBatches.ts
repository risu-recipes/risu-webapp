import type { Db, Tx } from "../../db/connection";
import { asc, gt } from "drizzle-orm";
import { recipes } from "../../db/schema";

export const recipeBatchSize = 500;

const columns = { id: recipes.id, ownerId: recipes.ownerId, visibility: recipes.visibility, language: recipes.language, ingredientCategories: recipes.ingredientCategories };

/** In batches, so a full scan never holds every recipe */
export function* recipesInBatches(db: Db | Tx) {
  let after = "";
  for (;;) {
    const batch = db.select(columns).from(recipes).where(gt(recipes.id, after)).orderBy(asc(recipes.id)).limit(recipeBatchSize).all();
    if (batch.length === 0) return;
    yield batch;
    after = batch.at(-1)!.id;
  }
}
