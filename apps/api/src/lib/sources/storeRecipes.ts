import type { Db } from "../../db/connection";
import type { FoundRecipe } from "./foundRecipe";
import { and, eq, inArray } from "drizzle-orm";
import { chunksOf } from "../../db/chunksOf";
import { peerRecipes, recipeSources, sourceRecipes } from "../../db/schema";
import { peerRecipeColumns } from "../communities/peerRecipes";

const batchSize = 200;

function storeBatch(db: Db, key: string, batch: FoundRecipe[]): void {
  db.transaction((tx) => {
    // The source may have been removed meanwhile
    if (!tx.select({ key: recipeSources.key }).from(recipeSources).where(eq(recipeSources.key, key)).get()) return;
    for (const { entry, recipe, pictures, originalUrl } of batch) {
      const columns = peerRecipeColumns(key, entry);
      const { id } = tx.insert(peerRecipes).values(columns).onConflictDoUpdate({ target: [peerRecipes.peerKey, peerRecipes.recipeId], set: columns }).returning({ id: peerRecipes.id }).get();
      const full = { recipe, pictures, originalUrl };
      tx.insert(sourceRecipes).values({ id, ...full }).onConflictDoUpdate({ target: sourceRecipes.id, set: full }).run();
    }
  });
}

/** Writes only what changed, and removes what the source no longer has */
export async function storeRecipes(db: Db, key: string, found: FoundRecipe[]): Promise<void> {
  const ids = new Set(found.map(({ entry }) => entry.id));
  const known = new Map(db.select({ id: peerRecipes.recipeId, version: peerRecipes.version }).from(peerRecipes).where(eq(peerRecipes.peerKey, key)).all().map((row) => [row.id, row.version]));
  for (const gone of chunksOf([...known.keys()].filter((id) => !ids.has(id)), batchSize)) {
    db.delete(peerRecipes).where(and(eq(peerRecipes.peerKey, key), inArray(peerRecipes.recipeId, gone))).run();
  }
  for (const batch of chunksOf(found.filter(({ entry }) => known.get(entry.id) !== entry.version), batchSize)) {
    storeBatch(db, key, batch);
    // Lets the server answer in between
    await Bun.sleep(0);
  }
}
