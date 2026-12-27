import type { Collection, CollectionListItem, CollectionMembership, CollectionPage, CollectionSummary, createCollectionSchema, publicCollectionsQuerySchema, updateCollectionSchema } from "@risu/shared/collection";
import type { CollectionContents } from "@risu/shared/recipeBatch";
import type { z } from "zod";
import type { ServiceCtx } from "../../context";
import type { Db } from "../../db/connection";
import type { CollectionRow } from "../../db/schema";
import type { Viewer } from "../auth/permissions";
import { maxCollectionRecipes } from "@risu/shared/collection";
import { and, count, desc, eq, inArray, max, ne, or, sql } from "drizzle-orm";
import { collectionRecipes, collections, user as userTable } from "../../db/schema";
import { notBannedNow } from "../auth/permissions";
import { householdMembersOf } from "../households/membership";
import { CodedHttpException } from "../http/errors";
import { assertCanBrowse } from "../instance/access";
import { readableHeads, readableRow } from "../recipes/recipeRows";
import { closeReportsOfCollection } from "../reports/reports";
import { escapeLike } from "../search/escapeLike";
import { collectionFull, findCollection, ownedCollection, readableCollection } from "./collectionAccess";
import { changeEntries, putInOrder } from "./collectionEntries";
import { publishCollectionChanged, touchAndPublish } from "./collectionEvents";
import { entriesOf, entryIds, hasOpenEntry, toCollection, toCollectionSummaries } from "./collectionView";
import { refreshSavedName, savedCollectionItems } from "./savedCollections";

export function createCollection(ctx: ServiceCtx, viewer: { id: string }, input: z.output<typeof createCollectionSchema>): Collection {
  const row = ctx.db.insert(collections).values({ ownerId: viewer.id, ...input }).returning().get();
  publishCollectionChanged(ctx, row);
  return toCollection(ctx, viewer, row);
}

export function getCollection(ctx: ServiceCtx, viewer: Viewer, id: string): Collection {
  return toCollection(ctx, viewer, readableCollection(ctx, viewer, id));
}

export function updateCollection(ctx: ServiceCtx, viewer: { id: string }, id: string, { recipes, ...details }: z.output<typeof updateCollectionSchema>): Collection {
  const before = ownedCollection(ctx, viewer, id);
  if (recipes) {
    // Only additions must be readable
    readableHeads(ctx, viewer, recipes.add);
  }
  const row = ctx.db.transaction((tx) => {
    if (recipes) {
      changeEntries(tx, id, recipes);
    }
    return tx.update(collections).set({ ...details, updatedAt: new Date() }).where(eq(collections.id, id)).returning().get();
  });
  // Savers only learn names given while public; republishing hands them the current one
  if (row.visibility === "public") {
    refreshSavedName(ctx.db, id, row.name);
  }
  publishCollectionChanged(ctx, row, before.visibility);
  return toCollection(ctx, viewer, row);
}

export async function deleteCollection(ctx: ServiceCtx, viewer: { id: string }, id: string): Promise<void> {
  const row = ownedCollection(ctx, viewer, id);
  ctx.db.delete(collections).where(eq(collections.id, id)).run();
  closeReportsOfCollection(ctx, id);
  // After the row, so a concurrent cover save sees it gone and removes its files
  await ctx.images.removeCollectionImages(id);
  // Saved entries stay (as "deleted"), so savers hear too
  publishCollectionChanged(ctx, row);
}

/** Appends; adding twice is a no-op */
export function addRecipe(ctx: ServiceCtx, viewer: { id: string }, id: string, recipeId: string): Collection {
  const collection = ownedCollection(ctx, viewer, id);
  readableRow(ctx, viewer, recipeId);
  const present = ctx.db.select().from(collectionRecipes).where(and(eq(collectionRecipes.collectionId, id), eq(collectionRecipes.recipeId, recipeId))).get();
  if (!present) {
    const stats = ctx.db.select({ total: count(), last: max(collectionRecipes.position) }).from(collectionRecipes).where(eq(collectionRecipes.collectionId, id)).get()!;
    if (stats.total >= maxCollectionRecipes) {
      throw collectionFull();
    }
    ctx.db.insert(collectionRecipes).values({ collectionId: id, recipeId, position: (stats.last ?? -1) + 1 }).run();
    touchAndPublish(ctx, id);
  }
  return toCollection(ctx, viewer, findCollection(ctx.db, id) ?? collection);
}

/** Works for unreadable entries too; unknown ids are a no-op */
export function removeRecipe(ctx: ServiceCtx, viewer: { id: string }, id: string, recipeId: string): void {
  ownedCollection(ctx, viewer, id);
  const removed = ctx.db.delete(collectionRecipes).where(and(eq(collectionRecipes.collectionId, id), eq(collectionRecipes.recipeId, recipeId))).returning().all();
  if (removed.length > 0) {
    touchAndPublish(ctx, id);
  }
}

/** `recipeIds` must name every entry once, unreadable ones too */
export function reorderRecipes(ctx: ServiceCtx, viewer: { id: string }, id: string, recipeIds: string[]): Collection {
  ownedCollection(ctx, viewer, id);
  const current = entryIds(ctx.db, id);
  if (recipeIds.length !== current.length || new Set(recipeIds).size !== recipeIds.length || !recipeIds.every((recipeId) => current.includes(recipeId))) {
    throw new CodedHttpException(400, "validation_failed", "Send every recipe of the collection exactly once");
  }
  const row = ctx.db.transaction((tx) => {
    putInOrder(tx, id, recipeIds);
    return tx.update(collections).set({ updatedAt: new Date() }).where(eq(collections.id, id)).returning().get();
  });
  publishCollectionChanged(ctx, row);
  return toCollection(ctx, viewer, row);
}

/** Last changed first */
function ownCollections(db: Db, userId: string): CollectionRow[] {
  return db.select().from(collections).where(eq(collections.ownerId, userId)).orderBy(desc(collections.updatedAt), desc(collections.createdAt)).all();
}

export function ownCollectionContents(ctx: ServiceCtx, viewer: { id: string }): CollectionContents[] {
  const own = ownCollections(ctx.db, viewer.id);
  const entries = entriesOf(ctx, viewer, own.map((row) => row.id));
  return own.map(({ id, name, visibility }) => ({ id, name, visibility, recipeIds: entries.get(id)!.ids }));
}

/** Last changed first; gone or private saved ones last, as stubs */
export function listCollections(ctx: ServiceCtx, viewer: { id: string }, source?: "own" | "saved" | "household"): CollectionListItem[] {
  const newestFirst = (a: CollectionSummary, b: CollectionSummary) => b.updatedAt.localeCompare(a.updatedAt) || a.id.localeCompare(b.id);
  if (source === "household") {
    return householdCollections(ctx, viewer);
  }
  const own = source === "saved" ? [] : toCollectionSummaries(ctx, viewer, ownCollections(ctx.db, viewer.id));
  if (source === "own") {
    return own;
  }
  const saved = savedCollectionItems(ctx, viewer.id);
  const shared = source === "saved" ? [] : householdCollections(ctx, viewer);
  const savedIds = new Set(saved.available.map((item) => item.id));
  const available = [...own, ...shared.filter((item) => !savedIds.has(item.id)), ...saved.available].sort(newestFirst);
  return [...available, ...saved.stubs];
}

/** Last changed first, empty ones too: nothing is hidden from the household */
function householdCollections(ctx: ServiceCtx, viewer: { id: string }): CollectionSummary[] {
  const members = householdMembersOf(ctx.db, viewer.id);
  if (!members) {
    return [];
  }
  const rows = ctx.db
    .select()
    .from(collections)
    .where(and(eq(collections.visibility, "household"), inArray(collections.ownerId, members), ne(collections.ownerId, viewer.id)))
    .orderBy(desc(collections.updatedAt), desc(collections.id))
    .all();
  return toCollectionSummaries(ctx, viewer, rows);
}

/**
 * Visitors only with public content on. Skips banned owners and collections without viewable recipes (except
 * own). `q` filters by name
 */
export function listPublicCollections(ctx: ServiceCtx, viewer: Viewer, query: z.output<typeof publicCollectionsQuerySchema>): CollectionPage {
  assertCanBrowse(ctx, viewer);
  const notEmpty = viewer ? or(eq(collections.ownerId, viewer.id), hasOpenEntry(ctx.db, viewer)) : hasOpenEntry(ctx.db, viewer);
  const nameMatches = query.q ? sql`lower(${collections.name}) like ${`%${escapeLike(query.q.toLowerCase())}%`} escape '\\'` : undefined;
  const where = and(eq(collections.visibility, "public"), notBannedNow(), notEmpty, query.ownerId ? eq(collections.ownerId, query.ownerId) : undefined, nameMatches);
  const total = ctx.db.select({ value: count() }).from(collections).innerJoin(userTable, eq(userTable.id, collections.ownerId)).where(where).get()?.value ?? 0;
  const rows = ctx.db
    .select({ collection: collections })
    .from(collections)
    .innerJoin(userTable, eq(userTable.id, collections.ownerId))
    .where(where)
    .orderBy(desc(collections.updatedAt), desc(collections.id))
    .limit(query.pageSize)
    .offset((query.page - 1) * query.pageSize)
    .all();
  return { items: toCollectionSummaries(ctx, viewer, rows.map((row) => row.collection)), total, page: query.page, pageSize: query.pageSize };
}

export function collectionsForRecipe(ctx: ServiceCtx, viewer: { id: string }, recipeId: string): CollectionMembership[] {
  readableRow(ctx, viewer, recipeId);
  const own = ownCollections(ctx.db, viewer.id);
  const entries = entriesOf(ctx, viewer, own.map((row) => row.id));
  return own.map((row) => {
    const { ids } = entries.get(row.id)!;
    return { id: row.id, name: row.name, visibility: row.visibility, recipeCount: ids.length, contains: ids.includes(recipeId) };
  });
}
