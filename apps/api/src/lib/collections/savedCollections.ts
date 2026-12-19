import type { CollectionListItem } from "@risu/shared/collection";
import type { ExportedSavedCollection } from "@risu/shared/export";
import type { AppContext } from "../../context";
import type { SavedCollectionRow } from "../../db/schema";
import { userTopic } from "@risu/shared/live";
import { and, desc, eq } from "drizzle-orm";
import { savedCollections, user as userTable } from "../../db/schema";
import { deletedUserId } from "../auth/deletedUser";
import { CodedHttpException } from "../http/errors";
import { ownerOf } from "../users/owners";
import { canReadCollection, findCollection, readableCollection } from "./collectionAccess";
import { displayNameOf, toCollectionStub, toCollectionSummary } from "./collectionView";

type Ctx = Pick<AppContext, "db" | "config" | "images" | "live" | "mailer" | "webhooks" | "log">;

/** Only someone else's public collection can be saved: 404 when the viewer cannot open it, 400 otherwise */
export function saveCollection(ctx: Ctx, viewer: { id: string }, collectionId: string): void {
  const row = readableCollection(ctx, viewer, collectionId);
  if (row.ownerId === viewer.id) {
    throw new CodedHttpException(400, "validation_failed", "You cannot save your own collection");
  }
  if (row.visibility !== "public") {
    throw new CodedHttpException(400, "validation_failed", "Only public collections can be saved");
  }
  const owner = ctx.db.select({ name: userTable.name, displayName: userTable.displayName }).from(userTable).where(eq(userTable.id, row.ownerId)).get()!;
  const snapshot = { ownerId: row.ownerId, name: row.name, ownerName: displayNameOf(owner) };
  ctx.db
    .insert(savedCollections)
    .values({ userId: viewer.id, collectionId, ...snapshot })
    .onConflictDoUpdate({ target: [savedCollections.userId, savedCollections.collectionId], set: snapshot })
    .run();
  ctx.live.hub.publish(userTopic(viewer.id), "changed", { resource: "collection", id: collectionId });
}

/** Idempotent; also removes entries of collections that are gone */
export function unsaveCollection(ctx: Ctx, viewer: { id: string }, collectionId: string): void {
  ctx.db.delete(savedCollections).where(and(eq(savedCollections.userId, viewer.id), eq(savedCollections.collectionId, collectionId))).run();
  ctx.live.hub.publish(userTopic(viewer.id), "changed", { resource: "collection", id: collectionId });
}

/** The user ids that saved the collection, so their devices reload when it changes */
export function collectionSavers(db: Ctx["db"], collectionId: string): string[] {
  return db.select({ userId: savedCollections.userId }).from(savedCollections).where(eq(savedCollections.collectionId, collectionId)).all().map((row) => row.userId);
}

/** Keeps the name that saved entries show once the collection is gone or private */
export function refreshSavedName(db: Ctx["db"], collectionId: string, name: string): void {
  db.update(savedCollections).set({ name }).where(eq(savedCollections.collectionId, collectionId)).run();
}

function entriesOf(db: Ctx["db"], userId: string): SavedCollectionRow[] {
  return db.select().from(savedCollections).where(eq(savedCollections.userId, userId)).orderBy(desc(savedCollections.savedAt)).all();
}

/** The user's saved collections: the ones they can still open as summaries, the rest as stubs */
export function savedCollectionItems(ctx: Ctx, userId: string): { available: CollectionListItem[]; stubs: CollectionListItem[] } {
  const available: CollectionListItem[] = [];
  const stubs: CollectionListItem[] = [];
  for (const entry of entriesOf(ctx.db, userId)) {
    const row = findCollection(ctx.db, entry.collectionId);
    if (row && row.ownerId !== userId && canReadCollection(ctx, { id: userId }, row)) {
      available.push(toCollectionSummary(ctx, { id: userId }, row));
    } else {
      stubs.push(toCollectionStub(ctx.db, entry));
    }
  }
  return { available, stubs };
}

/** The user's saved collections for the personal export: references with the stored name, never the recipes */
export function exportSavedCollections(ctx: Ctx, userId: string): ExportedSavedCollection[] {
  return entriesOf(ctx.db, userId).map((entry) => {
    const row = findCollection(ctx.db, entry.collectionId);
    return {
      collectionId: entry.collectionId,
      name: entry.name,
      owner: { ...ownerOf(ctx.db, entry.ownerId), displayName: entry.ownerName },
      available: row !== undefined && row.ownerId !== userId && canReadCollection(ctx, { id: userId }, row),
      savedAt: entry.savedAt.toISOString(),
    };
  });
}

/** Account deletion: saved entries of the user's collections show "Deleted user" from now on */
export function anonymizeCollectionOwner(db: Ctx["db"], userId: string): void {
  db.update(savedCollections).set({ ownerId: deletedUserId, ownerName: "Deleted user" }).where(eq(savedCollections.ownerId, userId)).run();
}
