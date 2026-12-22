import type { Db } from "../../db/connection";
import type { Tx } from "../instance/seedOnce";
import { asc, gt } from "drizzle-orm";
import { recipes } from "../../db/schema";

export const recipeBatchSize = 500;

const columns = { id: recipes.id, ownerId: recipes.ownerId, visibility: recipes.visibility, language: recipes.language, ingredientCategories: recipes.ingredientCategories };

/** Every recipe in id order, `recipeBatchSize` at a time with what matching needs, so a scan of all of them never holds all at once */
export function* recipesInBatches(db: Db | Tx) {
  let after = "";
  for (;;) {
    const batch = db.select(columns).from(recipes).where(gt(recipes.id, after)).orderBy(asc(recipes.id)).limit(recipeBatchSize).all();
    if (batch.length === 0) return;
    yield batch;
    after = batch.at(-1)!.id;
  }
}
