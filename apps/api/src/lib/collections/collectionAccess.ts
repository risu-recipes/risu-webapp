import type { AppContext } from "../../context";
import type { CollectionRow } from "../../db/schema";
import type { Viewer } from "../recipes/permissions";
import { eq } from "drizzle-orm";
import { collections, user as userTable } from "../../db/schema";
import { isBanned } from "../auth/permissions";
import { CodedHttpException } from "../http/errors";
import { readSettings } from "../instance/settings";
import { householdIdOf } from "../recipes/permissions";

type Ctx = Pick<AppContext, "db" | "config">;

export function findCollection(db: Ctx["db"], id: string): CollectionRow | undefined {
  return db.select().from(collections).where(eq(collections.id, id)).get();
}

/**
 * The one place that decides who may open a collection: the owner; members of the owner's household for Household
 * ones; everyone for public ones (visitors only while the admin allows public content), unless the owner is banned.
 */
export function canReadCollection(ctx: Ctx, viewer: Viewer, collection: Pick<CollectionRow, "ownerId" | "visibility">): boolean {
  if (viewer?.id === collection.ownerId) {
    return true;
  }
  if (collection.visibility === "household") {
    const household = viewer ? householdIdOf(ctx.db, collection.ownerId) : null;
    return household !== null && household === householdIdOf(ctx.db, viewer!.id);
  }
  if (collection.visibility !== "public" || (!viewer && !readSettings(ctx).publicContent)) {
    return false;
  }
  const owner = ctx.db.select().from(userTable).where(eq(userTable.id, collection.ownerId)).get();
  return owner !== undefined && !isBanned(owner);
}

/** The collection, or 404 when it is missing or the viewer may not open it (the same answer for both) */
export function readableCollection(ctx: Ctx, viewer: Viewer, id: string): CollectionRow {
  const row = findCollection(ctx.db, id);
  if (!row || !canReadCollection(ctx, viewer, row)) {
    throw new CodedHttpException(404, "not_found", "Collection not found");
  }
  return row;
}

/** For collections the viewer can open: 403 unless they own it */
export function ownedCollection(ctx: Ctx, viewer: { id: string }, id: string): CollectionRow {
  const row = readableCollection(ctx, viewer, id);
  if (row.ownerId !== viewer.id) {
    throw new CodedHttpException(403, "forbidden", "Only the owner can change this collection");
  }
  return row;
}
