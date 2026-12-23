import type { Collection, CollectionStub, CollectionSummary } from "@risu/shared/collection";
import type { SQL } from "drizzle-orm";
import type { ServiceCtx } from "../../context";
import type { CollectionRow, RecipeRow, SavedCollectionRow } from "../../db/schema";
import type { Viewer } from "../recipes/permissions";
import { and, asc, eq, exists, inArray, or } from "drizzle-orm";
import { collectionRecipes, collections, images, recipes, savedCollections, user as userTable } from "../../db/schema";
import { deletedUserId } from "../auth/deletedUser";
import { notBannedNow } from "../auth/permissions";
import { memberIdsQuery } from "../households/memberIds";
import { householdIdOf, readerFor } from "../recipes/permissions";
import { imageInfoFor } from "../recipes/recipeImages";
import { summariesFor } from "../recipes/recipes";
import { ownerOf } from "../users/owners";

type Db = ServiceCtx["db"];

/** Recipe ids of the collection in its order, whoever may open them */
export function entryIds(db: Db, collectionId: string): string[] {
  return db
    .select({ recipeId: collectionRecipes.recipeId })
    .from(collectionRecipes)
    .where(eq(collectionRecipes.collectionId, collectionId))
    .orderBy(asc(collectionRecipes.position), asc(collectionRecipes.addedAt))
    .all()
    .map((row) => row.recipeId);
}

/**
 * The entries the viewer may open, in order. Private recipes of others never count or show, and neither do public
 * recipes of banned owners (see `readerFor`)
 */
function readableEntries(ctx: ServiceCtx, viewer: Viewer, collectionId: string): { ids: string[]; unavailable: string[]; rows: Map<string, RecipeRow> } {
  const all = entryIds(ctx.db, collectionId);
  const rows = new Map(all.length === 0 ? [] : ctx.db.select().from(recipes).where(inArray(recipes.id, all)).all().map((row) => [row.id, row]));
  const canRead = readerFor(ctx, viewer);
  const ids = all.filter((id) => canRead(rows.get(id)!));
  const open = new Set(ids);
  return { ids, unavailable: all.filter((id) => !open.has(id)), rows };
}

/**
 * For `where` on collections, the SQL twin of `readableEntries`: the collection holds at least one recipe the viewer
 * can open. Keep the two in step.
 */
export function hasOpenEntry(db: Db, viewer: Viewer): SQL {
  const activeOwners = db.select({ id: userTable.id }).from(userTable).where(or(notBannedNow(), eq(userTable.id, deletedUserId)));
  const open: (SQL | undefined)[] = [and(eq(recipes.visibility, "public"), inArray(recipes.ownerId, activeOwners))];
  if (viewer) {
    open.push(eq(recipes.ownerId, viewer.id));
    const household = householdIdOf(db, viewer.id);
    if (household) {
      const members = memberIdsQuery(db, household);
      open.push(and(eq(recipes.visibility, "household"), inArray(recipes.ownerId, members)));
    }
  }
  const entries = db
    .select({ id: collectionRecipes.recipeId })
    .from(collectionRecipes)
    .innerJoin(recipes, eq(recipes.id, collectionRecipes.recipeId))
    .where(and(eq(collectionRecipes.collectionId, collections.id), or(...open)));
  return exists(entries);
}

/** Whether the collection has its own cover picture, and the version that busts caches (0 without one) */
export function collectionImageInfo(db: Db, collectionId: string): { hasCover: boolean; imageVersion: number } {
  const row = db
    .select({ updatedAt: images.updatedAt })
    .from(images)
    .where(and(eq(images.ownerType, "collection"), eq(images.ownerId, collectionId), eq(images.kind, "collection-cover")))
    .get();
  return row ? { hasCover: true, imageVersion: row.updatedAt.getTime() } : { hasCover: false, imageVersion: 0 };
}

function summaryOf(ctx: ServiceCtx, viewer: Viewer, row: CollectionRow, saved: boolean): { summary: CollectionSummary; entries: ReturnType<typeof readableEntries> } {
  const entries = readableEntries(ctx, viewer, row.id);
  const info = imageInfoFor(ctx.db, entries.ids);
  const coverId = entries.ids.find((id) => info.get(id)?.hasCover);
  return {
    entries,
    summary: {
      id: row.id,
      name: row.name,
      description: row.description,
      visibility: row.visibility,
      owner: ownerOf(ctx.db, row.ownerId),
      recipeCount: entries.ids.length,
      ...collectionImageInfo(ctx.db, row.id),
      coverRecipe: coverId ? { id: coverId, hasCover: true, imageVersion: info.get(coverId)!.imageVersion } : null,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      saved,
    },
  };
}

export function isSavedBy(db: Db, userId: string | undefined, collectionId: string): boolean {
  if (!userId) {
    return false;
  }
  return db.select().from(savedCollections).where(and(eq(savedCollections.userId, userId), eq(savedCollections.collectionId, collectionId))).get() !== undefined;
}

export function toCollectionSummary(ctx: ServiceCtx, viewer: Viewer, row: CollectionRow): CollectionSummary {
  return summaryOf(ctx, viewer, row, isSavedBy(ctx.db, viewer?.id, row.id)).summary;
}

/** The collection with its recipes as the viewer may see them; `unavailableRecipeIds` is for the owner only */
export function toCollection(ctx: ServiceCtx, viewer: Viewer, row: CollectionRow): Collection {
  const { summary, entries } = summaryOf(ctx, viewer, row, isSavedBy(ctx.db, viewer?.id, row.id));
  const summaries = summariesFor(ctx, viewer, entries.ids);
  return {
    ...summary,
    recipes: entries.ids.map((id) => summaries.get(id)!),
    unavailableRecipeIds: viewer?.id === row.ownerId ? entries.unavailable : [],
  };
}

export function toCollectionStub(db: Db, entry: SavedCollectionRow): CollectionStub {
  return {
    id: entry.collectionId,
    name: entry.name,
    owner: ownerOf(db, entry.ownerId, entry.ownerName),
    available: false,
    savedAt: entry.savedAt.toISOString(),
  };
}
