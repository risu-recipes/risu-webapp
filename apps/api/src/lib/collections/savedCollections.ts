import type { CollectionStub, CollectionSummary } from "@risu/shared/collection";
import type { ExportedSavedCollection } from "@risu/shared/export";
import type { ServiceCtx } from "../../context";
import type { Db, Writer } from "../../db/connection";
import type { CollectionRow, SavedCollectionRow } from "../../db/schema";
import { deletedUserName } from "@risu/shared/user";
import { and, desc, eq, inArray } from "drizzle-orm";
import { collections, savedCollections } from "../../db/schema";
import { deletedUserId } from "../auth/account/deletedUser";
import { CodedHttpException } from "../http/errors";
import { tellDevices } from "../live/tellDevices";
import { readerFor } from "../permissions/reader";
import { ownerOf, ownerOrFallback, ownersById, shownNameOf } from "../users/owners";
import { readableCollection } from "./collectionAccess";
import { toCollectionSummaries } from "./collectionView";

/** Only someone else's public collection can be saved: 404 when the viewer cannot open it, 400 otherwise */
export function saveCollection(ctx: ServiceCtx, viewer: { id: string }, collectionId: string): void {
  const row = readableCollection(ctx, viewer, collectionId);
  if (row.ownerId === viewer.id) {
    throw new CodedHttpException(400, "validation_failed", "You cannot save your own collection");
  }
  if (row.visibility !== "public") {
    throw new CodedHttpException(400, "validation_failed", "Only public collections can be saved");
  }
  const snapshot = { ownerId: row.ownerId, name: row.name, ownerName: shownNameOf(ctx.db, row.ownerId) };
  ctx.db
    .insert(savedCollections)
    .values({ userId: viewer.id, collectionId, ...snapshot })
    .onConflictDoUpdate({ target: [savedCollections.userId, savedCollections.collectionId], set: snapshot })
    .run();
  tellDevices(ctx, { userIds: [viewer.id] }, { resource: "collection", id: collectionId });
}

/** Idempotent; also removes entries of collections that are gone */
export function unsaveCollection(ctx: ServiceCtx, viewer: { id: string }, collectionId: string): void {
  ctx.db.delete(savedCollections).where(and(eq(savedCollections.userId, viewer.id), eq(savedCollections.collectionId, collectionId))).run();
  tellDevices(ctx, { userIds: [viewer.id] }, { resource: "collection", id: collectionId });
}

/** Which of these collections the user saved, whether they can still open them or not */
export function savedCollectionIdsOf(db: Db, userId: string, collectionIds: string[]): Set<string> {
  const rows = db.select({ id: savedCollections.collectionId }).from(savedCollections).where(and(eq(savedCollections.userId, userId), inArray(savedCollections.collectionId, collectionIds))).all();
  return new Set(rows.map((row) => row.id));
}

export function removeSavedCollections(db: Writer, userId: string, collectionIds: string[]): void {
  db.delete(savedCollections).where(and(eq(savedCollections.userId, userId), inArray(savedCollections.collectionId, collectionIds))).run();
}

/** The user ids that saved the collection, so their devices reload when it changes */
export function collectionSavers(db: Db, collectionId: string): string[] {
  return db.select({ userId: savedCollections.userId }).from(savedCollections).where(eq(savedCollections.collectionId, collectionId)).all().map((row) => row.userId);
}

/** Keeps the name that saved entries show once the collection is gone or private */
export function refreshSavedName(db: Writer, collectionId: string, name: string): void {
  db.update(savedCollections).set({ name }).where(eq(savedCollections.collectionId, collectionId)).run();
}

function savedEntriesOf(db: Db, userId: string): SavedCollectionRow[] {
  return db.select().from(savedCollections).where(eq(savedCollections.userId, userId)).orderBy(desc(savedCollections.savedAt)).all();
}

/** The collections that saved entries still lead to and the user can open, by id */
function openRowsOf(ctx: ServiceCtx, userId: string, entries: SavedCollectionRow[]): Map<string, CollectionRow> {
  const canRead = readerFor(ctx, { id: userId });
  const rows = ctx.db.select().from(collections).where(inArray(collections.id, entries.map((entry) => entry.collectionId))).all();
  return new Map(rows.filter((row) => row.ownerId !== userId && canRead(row)).map((row) => [row.id, row]));
}

/** The user's saved collections: the ones they can still open as summaries, the rest as stubs */
export function savedCollectionItems(ctx: ServiceCtx, userId: string): { available: CollectionSummary[]; stubs: CollectionStub[] } {
  const entries = savedEntriesOf(ctx.db, userId);
  const open = openRowsOf(ctx, userId, entries);
  const gone = entries.filter((entry) => !open.has(entry.collectionId));
  const owners = ownersById(ctx.db, gone.map((entry) => entry.ownerId));
  return {
    available: toCollectionSummaries(ctx, { id: userId }, entries.flatMap((entry) => open.get(entry.collectionId) ?? [])),
    stubs: gone.map((entry) => ({
      id: entry.collectionId,
      name: entry.name,
      owner: ownerOrFallback(owners.get(entry.ownerId), entry.ownerId, entry.ownerName),
      available: false,
      savedAt: entry.savedAt.toISOString(),
    })),
  };
}

/** The user's saved collections for the personal export: references with the stored name, never the recipes */
export function exportSavedCollections(ctx: ServiceCtx, userId: string): ExportedSavedCollection[] {
  const entries = savedEntriesOf(ctx.db, userId);
  const open = openRowsOf(ctx, userId, entries);
  return entries.map((entry) => ({
    collectionId: entry.collectionId,
    name: entry.name,
    owner: { ...ownerOf(ctx.db, entry.ownerId), displayName: entry.ownerName },
    available: open.has(entry.collectionId),
    savedAt: entry.savedAt.toISOString(),
  }));
}

/** Account deletion: saved entries of the user's collections show "Deleted user" from now on */
export function anonymizeCollectionOwner(db: Db, userId: string): void {
  db.update(savedCollections).set({ ownerId: deletedUserId, ownerName: deletedUserName }).where(eq(savedCollections.ownerId, userId)).run();
}
