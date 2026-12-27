import type { ServiceCtx } from "../../context";
import type { CollectionRow } from "../../db/schema";
import { eq } from "drizzle-orm";
import { collections } from "../../db/schema";
import { householdIdOf, memberIdsOfHousehold } from "../households/membership";
import { tellDevices } from "../live/tellDevices";
import { collectionSavers } from "./savedCollections";

/** Reloads owner's and savers' devices, plus the household if shared now or `before` */
export function publishCollectionChanged(ctx: ServiceCtx, collection: Pick<CollectionRow, "id" | "ownerId" | "visibility">, before?: CollectionRow["visibility"]): void {
  const isShared = collection.visibility === "household" || before === "household";
  tellDevices(
    ctx,
    { userIds: [collection.ownerId, ...collectionSavers(ctx.db, collection.id)], householdId: isShared ? householdIdOf(ctx.db, collection.ownerId) : null },
    { resource: "collection", id: collection.id }
  );
}

/** Notifies each viewer once; without an id they reload all */
export function publishCollectionsChanged(ctx: ServiceCtx, ownerId: string, changed: Pick<CollectionRow, "id" | "visibility">[]): void {
  if (changed.length === 0) {
    return;
  }
  const household = changed.some((collection) => collection.visibility === "household") ? householdIdOf(ctx.db, ownerId) : null;
  const members = household ? memberIdsOfHousehold(ctx.db, household) : [];
  const savers = changed.flatMap((collection) => collectionSavers(ctx.db, collection.id));
  tellDevices(ctx, { userIds: [ownerId, ...members, ...savers] }, { resource: "collection" });
}

/** No-op if deleted meanwhile */
export function touchAndPublish(ctx: ServiceCtx, id: string): void {
  const row = ctx.db.update(collections).set({ updatedAt: new Date() }).where(eq(collections.id, id)).returning().get();
  if (row) {
    publishCollectionChanged(ctx, row);
  }
}
