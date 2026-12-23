import type { Collection, CollectionListItem, CollectionMembership, CollectionPage, CollectionSummary, createCollectionSchema, publicCollectionsQuerySchema, updateCollectionSchema } from "@risu/shared/collection";
import type { z } from "zod";
import type { ServiceCtx } from "../../context";
import type { CollectionRow } from "../../db/schema";
import type { Viewer } from "../recipes/permissions";
import { maxCollectionRecipes } from "@risu/shared/collection";
import { householdTopic, userTopic } from "@risu/shared/live";
import { and, count, desc, eq, inArray, max, ne, or, sql } from "drizzle-orm";
import { collectionRecipes, collections, user as userTable } from "../../db/schema";
import { notBannedNow } from "../auth/permissions";
import { memberIdsQuery } from "../households/memberIds";
import { CodedHttpException } from "../http/errors";
import { readSettings } from "../instance/settings";
import { householdIdOf } from "../recipes/permissions";
import { readableRow } from "../recipes/recipeRows";
import { closeReportsOfCollection } from "../reports/reports";
import { escapeLike } from "../search/escapeLike";
import { findCollection, ownedCollection, readableCollection } from "./collectionAccess";
import { entryIds, hasOpenEntry, toCollection, toCollectionSummary } from "./collectionView";
import { collectionSavers, refreshSavedName, savedCollectionItems } from "./savedCollections";

/**
 * Tells the owner's and the savers' open devices to reload the collection, and the owner's household when the
 * collection is or (`before`: the visibility it had) was shared with it, so it also disappears there
 */
export function publishChanged(ctx: ServiceCtx, collection: Pick<CollectionRow, "id" | "ownerId" | "visibility">, before?: CollectionRow["visibility"]): void {
  const payload = { resource: "collection", id: collection.id };
  for (const userId of [collection.ownerId, ...collectionSavers(ctx.db, collection.id)]) {
    ctx.live.hub.publish(userTopic(userId), "changed", payload);
  }
  if (collection.visibility === "household" || before === "household") {
    const household = householdIdOf(ctx.db, collection.ownerId);
    if (household) {
      ctx.live.hub.publish(householdTopic(household), "changed", payload);
    }
  }
}

/** Marks the collection as changed and tells who sees it; nothing when it was deleted in the meantime */
export function touchAndPublish(ctx: ServiceCtx, id: string): void {
  const row = ctx.db.update(collections).set({ updatedAt: new Date() }).where(eq(collections.id, id)).returning().get();
  if (row) {
    publishChanged(ctx, row);
  }
}

export function createCollection(ctx: ServiceCtx, viewer: { id: string }, input: z.output<typeof createCollectionSchema>): Collection {
  const row = ctx.db.insert(collections).values({ ownerId: viewer.id, ...input }).returning().get();
  publishChanged(ctx, row);
  return toCollection(ctx, viewer, row);
}

export function getCollection(ctx: ServiceCtx, viewer: Viewer, id: string): Collection {
  return toCollection(ctx, viewer, readableCollection(ctx, viewer, id));
}

export function updateCollection(ctx: ServiceCtx, viewer: { id: string }, id: string, patch: z.output<typeof updateCollectionSchema>): Collection {
  const before = ownedCollection(ctx, viewer, id);
  const row = ctx.db.update(collections).set({ ...patch, updatedAt: new Date() }).where(eq(collections.id, id)).returning().get();
  // Savers may only learn names given while it is public: a rename while private (or while going private) stays
  // the owner's, and publishing again hands savers the current name
  if (row.visibility === "public") {
    refreshSavedName(ctx.db, id, row.name);
  }
  publishChanged(ctx, row, before.visibility);
  return toCollection(ctx, viewer, row);
}

export async function deleteCollection(ctx: ServiceCtx, viewer: { id: string }, id: string): Promise<void> {
  const row = ownedCollection(ctx, viewer, id);
  // Savers are looked up first: their entries stay (as "deleted"), the collection goes
  const savers = collectionSavers(ctx.db, id);
  ctx.db.delete(collections).where(eq(collections.id, id)).run();
  closeReportsOfCollection(ctx, id);
  // After the row, so a cover saved at the same time sees the collection gone and removes its files itself
  await ctx.images.removeCollectionImages(id);
  for (const userId of [row.ownerId, ...savers]) {
    ctx.live.hub.publish(userTopic(userId), "changed", { resource: "collection", id });
  }
  const household = row.visibility === "household" ? householdIdOf(ctx.db, row.ownerId) : null;
  if (household) {
    ctx.live.hub.publish(householdTopic(household), "changed", { resource: "collection", id });
  }
}

/** Adds a recipe the owner can open at the end; adding it twice changes nothing */
export function addRecipe(ctx: ServiceCtx, viewer: { id: string }, id: string, recipeId: string): Collection {
  const collection = ownedCollection(ctx, viewer, id);
  readableRow(ctx, viewer, recipeId);
  const present = ctx.db.select().from(collectionRecipes).where(and(eq(collectionRecipes.collectionId, id), eq(collectionRecipes.recipeId, recipeId))).get();
  if (!present) {
    const stats = ctx.db.select({ total: count(), last: max(collectionRecipes.position) }).from(collectionRecipes).where(eq(collectionRecipes.collectionId, id)).get()!;
    if (stats.total >= maxCollectionRecipes) {
      throw new CodedHttpException(400, "validation_failed", `A collection holds at most ${maxCollectionRecipes} recipes`);
    }
    ctx.db.insert(collectionRecipes).values({ collectionId: id, recipeId, position: (stats.last ?? -1) + 1 }).run();
    touchAndPublish(ctx, id);
  }
  return toCollection(ctx, viewer, findCollection(ctx.db, id) ?? collection);
}

/** Works for entries the owner cannot open anymore too; removing something that is not in it changes nothing */
export function removeRecipe(ctx: ServiceCtx, viewer: { id: string }, id: string, recipeId: string): void {
  ownedCollection(ctx, viewer, id);
  const removed = ctx.db.delete(collectionRecipes).where(and(eq(collectionRecipes.collectionId, id), eq(collectionRecipes.recipeId, recipeId))).returning().all();
  if (removed.length > 0) {
    touchAndPublish(ctx, id);
  }
}

/** `recipeIds` must name every entry once, including the ones the owner cannot open anymore */
export function reorderRecipes(ctx: ServiceCtx, viewer: { id: string }, id: string, recipeIds: string[]): Collection {
  ownedCollection(ctx, viewer, id);
  const current = entryIds(ctx.db, id);
  if (recipeIds.length !== current.length || new Set(recipeIds).size !== recipeIds.length || !recipeIds.every((recipeId) => current.includes(recipeId))) {
    throw new CodedHttpException(400, "validation_failed", "Send every recipe of the collection exactly once");
  }
  const row = ctx.db.transaction((tx) => {
    recipeIds.forEach((recipeId, position) => {
      tx.update(collectionRecipes).set({ position }).where(and(eq(collectionRecipes.collectionId, id), eq(collectionRecipes.recipeId, recipeId))).run();
    });
    return tx.update(collections).set({ updatedAt: new Date() }).where(eq(collections.id, id)).returning().get();
  });
  publishChanged(ctx, row);
  return toCollection(ctx, viewer, row);
}

/** The viewer's own collections and the ones they saved, last changed first; saved ones that are gone or private come last as stubs */
export function listCollections(ctx: ServiceCtx, viewer: { id: string }, source?: "own" | "saved" | "household"): CollectionListItem[] {
  const newestFirst = (a: CollectionSummary, b: CollectionSummary) => b.updatedAt.localeCompare(a.updatedAt) || a.id.localeCompare(b.id);
  if (source === "household") {
    return householdCollections(ctx, viewer);
  }
  const own: CollectionSummary[] =
    source === "saved" ? [] : ctx.db.select().from(collections).where(eq(collections.ownerId, viewer.id)).orderBy(desc(collections.updatedAt), desc(collections.createdAt)).all().map((row) => toCollectionSummary(ctx, viewer, row));
  if (source === "own") {
    return own;
  }
  const saved = savedCollectionItems(ctx, viewer.id);
  const shared = source === "saved" ? [] : householdCollections(ctx, viewer);
  const savedIds = new Set(saved.available.map((item) => item.id));
  const available = [...own, ...shared.filter((item) => !savedIds.has(item.id)), ...(saved.available as CollectionSummary[])].sort(newestFirst);
  return [...available, ...saved.stubs];
}

/** The Household collections of the other members of the viewer's household, last changed first (empty ones too: nothing is hidden from the household) */
function householdCollections(ctx: ServiceCtx, viewer: { id: string }): CollectionSummary[] {
  const household = householdIdOf(ctx.db, viewer.id);
  if (!household) {
    return [];
  }
  const members = memberIdsQuery(ctx.db, household);
  return ctx.db
    .select()
    .from(collections)
    .where(and(eq(collections.visibility, "household"), inArray(collections.ownerId, members), ne(collections.ownerId, viewer.id)))
    .orderBy(desc(collections.updatedAt), desc(collections.id))
    .all()
    .map((row) => toCollectionSummary(ctx, viewer, row));
}

/**
 * Public collections of everyone, or of one owner; visitors only while the admin allows public content. Banned owners
 * are left out, and so are collections with no recipe the viewer can open, except the viewer's own. `q` narrows by name
 */
export function listPublicCollections(ctx: ServiceCtx, viewer: Viewer, query: z.output<typeof publicCollectionsQuerySchema>): CollectionPage {
  if (!viewer && !readSettings(ctx).publicContent) {
    throw new CodedHttpException(401, "unauthorized", "Sign in first");
  }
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
  return { items: rows.map((row) => toCollectionSummary(ctx, viewer, row.collection)), total, page: query.page, pageSize: query.pageSize };
}

/** All of the viewer's own collections, with whether each holds the recipe, for the "add to collection" sheet */
export function collectionsForRecipe(ctx: ServiceCtx, viewer: { id: string }, recipeId: string): CollectionMembership[] {
  readableRow(ctx, viewer, recipeId);
  return ctx.db
    .select()
    .from(collections)
    .where(eq(collections.ownerId, viewer.id))
    .orderBy(desc(collections.updatedAt), desc(collections.createdAt))
    .all()
    .map((row) => {
      const ids = entryIds(ctx.db, row.id);
      return { id: row.id, name: row.name, visibility: row.visibility, recipeCount: toCollectionSummary(ctx, viewer, row).recipeCount, contains: ids.includes(recipeId) };
    });
}
