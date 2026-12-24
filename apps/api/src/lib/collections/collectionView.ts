import type { Collection, CollectionSummary } from "@risu/shared/collection";
import type { SQL } from "drizzle-orm";
import type { ServiceCtx } from "../../context";
import type { Db } from "../../db/connection";
import type { CollectionRow } from "../../db/schema";
import type { Viewer } from "../auth/permissions";
import type { RecipeImageInfo } from "../recipes/recipeImages";
import { centredPosition } from "@risu/shared/image";
import { and, asc, eq, exists, inArray, or } from "drizzle-orm";
import { collectionRecipes, collections, images, recipes, savedCollections } from "../../db/schema";
import { positionOf } from "../images/imageService";
import { readerFor } from "../permissions/reader";
import { householdWhere, publicWhere } from "../recipes/readerScopes";
import { imageInfoFor } from "../recipes/recipeImages";
import { summariesFor } from "../recipes/recipeView";
import { ownerOrFallback, ownersById } from "../users/owners";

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

interface Entries {
  /** The recipes the viewer may open, in the collection's order */
  ids: string[];
  unavailable: string[];
}

/**
 * The entries of each collection, by its id. Private recipes of others never count or show, and neither do public
 * recipes of banned owners (see `readerFor`)
 */
export function entriesOf(ctx: ServiceCtx, viewer: Viewer, collectionIds: string[]): Map<string, Entries> {
  const rows = ctx.db
    .select({ collectionId: collectionRecipes.collectionId, id: recipes.id, ownerId: recipes.ownerId, visibility: recipes.visibility })
    .from(collectionRecipes)
    .innerJoin(recipes, eq(recipes.id, collectionRecipes.recipeId))
    .where(inArray(collectionRecipes.collectionId, collectionIds))
    .orderBy(asc(collectionRecipes.position), asc(collectionRecipes.addedAt))
    .all();
  const canRead = readerFor(ctx, viewer);
  const entries = new Map<string, Entries>(collectionIds.map((id) => [id, { ids: [], unavailable: [] }]));
  for (const row of rows) {
    const { ids, unavailable } = entries.get(row.collectionId)!;
    (canRead(row) ? ids : unavailable).push(row.id);
  }
  return entries;
}

/** For `where` on collections: the collection holds at least one recipe the viewer can open (the rule of `entriesOf`) */
export function hasOpenEntry(db: Db, viewer: Viewer): SQL {
  const open = or(publicWhere(db), viewer ? eq(recipes.ownerId, viewer.id) : undefined, viewer ? householdWhere(db, viewer.id) : undefined);
  const entries = db
    .select({ id: collectionRecipes.recipeId })
    .from(collectionRecipes)
    .innerJoin(recipes, eq(recipes.id, collectionRecipes.recipeId))
    .where(and(eq(collectionRecipes.collectionId, collections.id), open));
  return exists(entries);
}

type CoverInfo = Pick<CollectionSummary, "imageVersion" | "coverPosition">;

/** What the images table says about each collection's own cover picture; collections without one are missing */
function coversOf(db: Db, collectionIds: string[]): Map<string, CoverInfo> {
  const rows = db
    .select({ id: images.ownerId, positionX: images.positionX, positionY: images.positionY, updatedAt: images.updatedAt })
    .from(images)
    .where(and(eq(images.ownerType, "collection"), inArray(images.ownerId, collectionIds), eq(images.kind, "collection-cover")))
    .all();
  return new Map(rows.map((row) => [row.id, { imageVersion: row.updatedAt.getTime(), coverPosition: positionOf(row) }]));
}

/** Which of the collections the user has saved */
function savedIdsOf(db: Db, userId: string | undefined, collectionIds: string[]): Set<string> {
  if (!userId) {
    return new Set();
  }
  const rows = db.select({ id: savedCollections.collectionId }).from(savedCollections).where(and(eq(savedCollections.userId, userId), inArray(savedCollections.collectionId, collectionIds))).all();
  return new Set(rows.map((row) => row.id));
}

/** The collections as the viewer sees them, in the order of `rows`; the number of queries does not grow with them */
export function toCollectionSummaries(ctx: ServiceCtx, viewer: Viewer, rows: CollectionRow[]): CollectionSummary[] {
  const ids = rows.map((row) => row.id);
  return summariesWith(ctx, viewer, rows, entriesOf(ctx, viewer, ids));
}

const coverRecipeOf = (id: string, { hasCover, coverPosition, imageVersion }: RecipeImageInfo) => ({ id, hasCover, coverPosition, imageVersion });

function summariesWith(ctx: ServiceCtx, viewer: Viewer, rows: CollectionRow[], entries: Map<string, Entries>): CollectionSummary[] {
  const ids = rows.map((row) => row.id);
  const recipeImages = imageInfoFor(ctx.db, [...new Set([...entries.values()].flatMap((entry) => entry.ids))]);
  const covers = coversOf(ctx.db, ids);
  const owners = ownersById(ctx.db, rows.map((row) => row.ownerId));
  const saved = savedIdsOf(ctx.db, viewer?.id, ids);
  return rows.map((row) => {
    const recipeIds = entries.get(row.id)!.ids;
    const cover = covers.get(row.id);
    const coverId = recipeIds.find((id) => recipeImages.get(id)!.hasCover);
    return {
      id: row.id,
      name: row.name,
      description: row.description,
      visibility: row.visibility,
      owner: ownerOrFallback(owners.get(row.ownerId), row.ownerId, ""),
      recipeCount: recipeIds.length,
      hasCover: cover !== undefined,
      coverPosition: cover?.coverPosition ?? centredPosition,
      imageVersion: cover?.imageVersion ?? 0,
      coverRecipe: coverId ? coverRecipeOf(coverId, recipeImages.get(coverId)!) : null,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      saved: saved.has(row.id),
    };
  });
}

/** The collection with its recipes as the viewer may see them; `unavailableRecipeIds` is for the owner only */
export function toCollection(ctx: ServiceCtx, viewer: Viewer, row: CollectionRow): Collection {
  const entries = entriesOf(ctx, viewer, [row.id]);
  const [summary] = summariesWith(ctx, viewer, [row], entries);
  const { ids, unavailable } = entries.get(row.id)!;
  const recipes = summariesFor(ctx, viewer, ids);
  return {
    ...summary,
    recipes: ids.map((id) => recipes.get(id)!),
    unavailableRecipeIds: viewer?.id === row.ownerId ? unavailable : [],
  };
}
