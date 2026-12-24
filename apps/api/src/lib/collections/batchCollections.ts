import type { BatchCollections, BatchCollectionsResult } from "@risu/shared/recipeBatch";
import type { ServiceCtx } from "../../context";
import type { Tx } from "../../db/connection";
import type { CollectionRow } from "../../db/schema";
import { createCollectionSchema } from "@risu/shared/collection";
import { inArray } from "drizzle-orm";
import { collections } from "../../db/schema";
import { idsIn } from "../recipes/batch/changeLinks";
import { readableHeads } from "../recipes/recipeRows";
import { ownedCollection } from "./collectionAccess";
import { putIn, takeOut } from "./collectionEntries";
import { publishCollectionsChanged } from "./collectionEvents";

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
