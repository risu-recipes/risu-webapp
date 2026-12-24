import type { DbConfigCtx } from "../../context";
import type { Db } from "../../db/connection";
import type { CollectionRow } from "../../db/schema";
import type { Viewer } from "../auth/permissions";
import { maxCollectionRecipes } from "@risu/shared/collection";
import { eq } from "drizzle-orm";
import { collections } from "../../db/schema";
import { CodedHttpException } from "../http/errors";
import { canRead } from "../permissions/reader";

export function findCollection(db: Db, id: string): CollectionRow | undefined {
  return db.select().from(collections).where(eq(collections.id, id)).get();
}

/** The collection, or 404 when it is missing or the viewer may not open it (the same answer for both) */
export function readableCollection(ctx: DbConfigCtx, viewer: Viewer, id: string): CollectionRow {
  const row = findCollection(ctx.db, id);
  if (!row || !canRead(ctx, viewer, row)) {
    throw new CodedHttpException(404, "not_found", "Collection not found");
  }
  return row;
}

/** For collections the viewer can open: 403 unless they own it */
export function ownedCollection(ctx: DbConfigCtx, viewer: { id: string }, id: string): CollectionRow {
  const row = readableCollection(ctx, viewer, id);
  if (row.ownerId !== viewer.id) {
    throw new CodedHttpException(403, "forbidden", "Only the owner can change this collection");
  }
  return row;
}

export const collectionFull = () => new CodedHttpException(409, "collection_full", `A collection holds at most ${maxCollectionRecipes} recipes`);
