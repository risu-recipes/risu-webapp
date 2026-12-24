import type { ServiceCtx } from "../../context";
import type { CollectionRow } from "../../db/schema";
import { eq } from "drizzle-orm";
import { collections } from "../../db/schema";
import { householdIdOf } from "../households/membership";
import { tellDevices } from "../live/tellDevices";
import { collectionSavers } from "./savedCollections";

/**
 * Tells the owner's and the savers' open devices to reload the collection, and the owner's household when the
 * collection is or (`before`: the visibility it had) was shared with it, so it also disappears there
 */
export function publishCollectionChanged(ctx: ServiceCtx, collection: Pick<CollectionRow, "id" | "ownerId" | "visibility">, before?: CollectionRow["visibility"]): void {
  const isShared = collection.visibility === "household" || before === "household";
  tellDevices(
    ctx,
    { userIds: [collection.ownerId, ...collectionSavers(ctx.db, collection.id)], householdId: isShared ? householdIdOf(ctx.db, collection.ownerId) : null },
    { resource: "collection", id: collection.id }
  );
}

/** Marks the collection as changed and tells who sees it; nothing when it was deleted in the meantime */
export function touchAndPublish(ctx: ServiceCtx, id: string): void {
  const row = ctx.db.update(collections).set({ updatedAt: new Date() }).where(eq(collections.id, id)).returning().get();
  if (row) {
    publishCollectionChanged(ctx, row);
  }
}
