import type { CollectionVisibility } from "@risu/shared/collection";
import type { BatchCollectionDeleteResult, BatchCollectionVisibility, BatchCollectionVisibilityResult } from "@risu/shared/collectionBatch";
import type { ServiceCtx } from "../../context";
import type { CollectionRow } from "../../db/schema";
import { collectionVisibilities } from "@risu/shared/collection";
import { inArray } from "drizzle-orm";
import { collections } from "../../db/schema";
import { CodedHttpException } from "../http/errors";
import { tellDevices } from "../live/tellDevices";
import { readerFor } from "../permissions/reader";
import { closeReportsOfCollection } from "../reports/reports";
import { publishCollectionsChanged } from "./collectionEvents";
import { refreshSavedName, removeSavedCollections, savedCollectionIdsOf } from "./savedCollections";

/** 404 `collections_gone` for missing or unreadable, without saying which */
function readableCollections(ctx: ServiceCtx, viewer: { id: string }, ids: string[]): CollectionRow[] {
  const canRead = readerFor(ctx, viewer);
  const found = new Map(ctx.db.select().from(collections).where(inArray(collections.id, ids)).all().map((row) => [row.id, row]));
  return ids.map((id) => {
    const row = found.get(id);
    if (!row || !canRead(row)) {
      throw new CodedHttpException(404, "collections_gone", "One of the collections was not found; nothing was changed");
    }
    return row;
  });
}

/** All or nothing */
export function batchCollectionVisibility(ctx: ServiceCtx, viewer: { id: string }, { changes }: BatchCollectionVisibility): BatchCollectionVisibilityResult {
  const wanted = new Map<string, CollectionVisibility>(changes.flatMap(({ visibility, collectionIds }) => collectionIds.map((id) => [id, visibility] as const)));
  const rows = readableCollections(ctx, viewer, [...wanted.keys()]);
  if (rows.some((row) => row.ownerId !== viewer.id)) {
    throw new CodedHttpException(403, "forbidden", "Only the owner can change a collection");
  }
  const changed = rows.filter((row) => wanted.get(row.id) !== row.visibility);
  ctx.db.transaction((tx) => {
    for (const visibility of collectionVisibilities) {
      const ids = changed.filter((row) => wanted.get(row.id) === visibility).map((row) => row.id);
      tx.update(collections).set({ visibility, updatedAt: new Date() }).where(inArray(collections.id, ids)).run();
    }
    // Savers see the current name once it is public
    changed.filter((row) => wanted.get(row.id) === "public").forEach((row) => refreshSavedName(tx, row.id, row.name));
  });
  // Old and new: also leaves households it was shared with
  publishCollectionsChanged(ctx, viewer.id, changed.flatMap((row) => [row, { id: row.id, visibility: wanted.get(row.id)! }]));
  const before = collectionVisibilities.map((visibility) => ({ visibility, collectionIds: changed.filter((row) => row.visibility === visibility).map((row) => row.id) }));
  return { before: before.filter((change) => change.collectionIds.length > 0) };
}

/** Deletes own, unsaves others (even gone or private); anything else refuses the whole batch */
export async function batchDeleteCollections(ctx: ServiceCtx, viewer: { id: string }, collectionIds: string[]): Promise<BatchCollectionDeleteResult> {
  const saved = savedCollectionIdsOf(ctx.db, viewer.id, collectionIds);
  const own = readableCollections(ctx, viewer, collectionIds.filter((id) => !saved.has(id)));
  if (own.some((row) => row.ownerId !== viewer.id)) {
    throw new CodedHttpException(403, "forbidden", "You can only delete your own collections and remove the ones you saved");
  }
  const ownIds = own.map((row) => row.id);
  ctx.db.transaction((tx) => {
    tx.delete(collections).where(inArray(collections.id, ownIds)).run();
    removeSavedCollections(tx, viewer.id, [...saved]);
  });
  ownIds.forEach((id) => closeReportsOfCollection(ctx, id));
  if (own.length > 0) {
    publishCollectionsChanged(ctx, viewer.id, own);
  } else {
    tellDevices(ctx, { userIds: [viewer.id] }, { resource: "collection" });
  }
  await removePictures(ctx, ownIds);
  return { deleted: own.length, unsaved: saved.size };
}

/** Collections are already gone: file errors must not fail the deletion */
async function removePictures(ctx: ServiceCtx, collectionIds: string[]): Promise<void> {
  for (const collectionId of collectionIds) {
    await ctx.images.removeCollectionImages(collectionId).catch((error: unknown) => ctx.log.error("http", "Removing the picture of a deleted collection failed", { collectionId, error }));
  }
}
