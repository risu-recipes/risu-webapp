import type { BatchCollections, BatchCollectionsResult } from "@risu/shared/recipeBatch";
import type { ServiceCtx } from "../../context";
import type { Tx } from "../../db/connection";
import type { CollectionRow } from "../../db/schema";
import { createCollectionSchema, maxCollectionRecipes } from "@risu/shared/collection";
import { and, eq, inArray } from "drizzle-orm";
import { collectionRecipes, collections } from "../../db/schema";
import { idsIn } from "../recipes/batch/changeLinks";
import { readableHeads } from "../recipes/recipeRows";
import { collectionFull, ownedCollection } from "./collectionAccess";
import { publishCollectionsChanged } from "./collectionEvents";

type Removal = BatchCollectionsResult["removed"][number];
type Addition = BatchCollections["add"][number];

/** Takes the recipes out and keeps where they were, so an undo puts each back in its place */
function takeOut(tx: Tx, { id, recipeIds }: BatchCollections["remove"][number]): Removal {
  const rows = tx
    .delete(collectionRecipes)
    .where(and(eq(collectionRecipes.collectionId, id), inArray(collectionRecipes.recipeId, recipeIds)))
    .returning({ recipeId: collectionRecipes.recipeId, position: collectionRecipes.position })
    .all();
  return { id, recipeIds: rows.map((row) => row.recipeId), positions: rows.map((row) => row.position) };
}

/** Puts in the recipes the collection does not have yet; answers which ones those were */
function putIn(tx: Tx, { id, recipeIds, positions }: Addition): { id: string; recipeIds: string[] } {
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

function start(tx: Tx, ownerId: string, { name, recipeIds }: BatchCollections["create"][number]): CollectionRow {
  const row = tx.insert(collections).values({ ownerId, ...createCollectionSchema.parse({ name }) }).returning().get();
  putIn(tx, { id: row.id, recipeIds });
  return row;
}

/** Puts many recipes into the viewer's own collections, new ones included, and takes others out, all or nothing */
export function batchCollections(ctx: ServiceCtx, viewer: { id: string }, changes: BatchCollections): BatchCollectionsResult {
  // Taking a recipe out needs no right to read it: it may have turned private meanwhile
  readableHeads(ctx, viewer, idsIn(changes.create, changes.add));
  [...changes.add, ...changes.remove].forEach(({ id }) => ownedCollection(ctx, viewer, id));
  const { result, changed } = ctx.db.transaction((tx) => {
    const removed = changes.remove.map((change) => takeOut(tx, change)).filter((change) => change.recipeIds.length > 0);
    const added = changes.add.map((change) => putIn(tx, change)).filter((change) => change.recipeIds.length > 0);
    const created = changes.create.map((change) => start(tx, viewer.id, change));
    const touched = tx.update(collections).set({ updatedAt: new Date() }).where(inArray(collections.id, [...removed, ...added].map(({ id }) => id))).returning().all();
    return { result: { created: created.map(({ id, name }) => ({ id, name })), added, removed }, changed: [...touched, ...created] };
  });
  publishCollectionsChanged(ctx, viewer.id, changed);
  return result;
}
