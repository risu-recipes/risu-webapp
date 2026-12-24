import type { UpdateCollectionRecipes } from "@risu/shared/collection";
import type { BatchCollections, BatchCollectionsResult } from "@risu/shared/recipeBatch";
import type { Tx } from "../../db/connection";
import { maxCollectionRecipes } from "@risu/shared/collection";
import { and, asc, eq, inArray } from "drizzle-orm";
import { collectionRecipes } from "../../db/schema";
import { collectionFull } from "./collectionAccess";

type Removal = BatchCollectionsResult["removed"][number];
type Addition = BatchCollections["add"][number];

/** Takes the recipes out and keeps where they were, so an undo puts each back in its place */
export function takeOut(tx: Tx, { id, recipeIds }: BatchCollections["remove"][number]): Removal {
  const rows = tx
    .delete(collectionRecipes)
    .where(and(eq(collectionRecipes.collectionId, id), inArray(collectionRecipes.recipeId, recipeIds)))
    .returning({ recipeId: collectionRecipes.recipeId, position: collectionRecipes.position })
    .all();
  return { id, recipeIds: rows.map((row) => row.recipeId), positions: rows.map((row) => row.position) };
}

/** Puts in the recipes the collection does not have yet; answers which ones those were */
export function putIn(tx: Tx, { id, recipeIds, positions }: Addition): { id: string; recipeIds: string[] } {
  const entries = tx.select({ recipeId: collectionRecipes.recipeId, position: collectionRecipes.position }).from(collectionRecipes).where(eq(collectionRecipes.collectionId, id)).all();
  const present = new Set(entries.map((entry) => entry.recipeId));
  const end = Math.max(-1, ...entries.map((entry) => entry.position)) + 1;
  const added = recipeIds
    .map((recipeId, index) => ({ collectionId: id, recipeId, position: positions?.[index] ?? end + index }))
    .filter((entry) => !present.has(entry.recipeId));
  if (entries.length + added.length > maxCollectionRecipes) {
    throw collectionFull();
  }
  if (added.length > 0) {
    tx.insert(collectionRecipes).values(added).run();
  }
  return { id, recipeIds: added.map((entry) => entry.recipeId) };
}

/** Gives the entries the positions of the list; an id that is not in the collection changes nothing */
export function putInOrder(tx: Tx, id: string, recipeIds: string[]): void {
  recipeIds.forEach((recipeId, position) => {
    tx.update(collectionRecipes).set({ position }).where(and(eq(collectionRecipes.collectionId, id), eq(collectionRecipes.recipeId, recipeId))).run();
  });
}

/** Removals, additions and the new order in one go; entries the order does not name keep their order after the named ones */
export function changeEntries(tx: Tx, id: string, { add, remove, order }: UpdateCollectionRecipes): void {
  if (remove.length > 0) {
    takeOut(tx, { id, recipeIds: remove });
  }
  putIn(tx, { id, recipeIds: add });
  if (order) {
    const entries = tx
      .select({ recipeId: collectionRecipes.recipeId })
      .from(collectionRecipes)
      .where(eq(collectionRecipes.collectionId, id))
      .orderBy(asc(collectionRecipes.position), asc(collectionRecipes.addedAt))
      .all()
      .map((entry) => entry.recipeId);
    const present = new Set(entries);
    const named = new Set(order);
    putInOrder(tx, id, [...order.filter((recipeId) => present.has(recipeId)), ...entries.filter((recipeId) => !named.has(recipeId))]);
  }
}
