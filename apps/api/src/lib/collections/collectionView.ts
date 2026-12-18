import type { Collection, CollectionStub, CollectionSummary } from "@risu/shared/collection";
import type { SQL } from "drizzle-orm";
import type { AppContext } from "../../context";
import type { CollectionRow, RecipeRow, SavedCollectionRow } from "../../db/schema";
import type { Viewer } from "../recipes/permissions";
import { and, asc, eq, exists, inArray, or } from "drizzle-orm";
import { collectionRecipes, collections, householdMembers, recipes, savedCollections, user as userTable } from "../../db/schema";
import { deletedUserId } from "../auth/deletedUser";
import { notBannedNow } from "../auth/permissions";
import { canRead, householdIdOf } from "../recipes/permissions";
import { imageInfoFor } from "../recipes/recipeImages";
import { summariesFor } from "../recipes/recipes";
import { ownerOf } from "../users/owners";

type Ctx = Pick<AppContext, "db" | "config" | "images" | "live" | "mailer" | "webhooks" | "log">;
type Db = Ctx["db"];

export function displayNameOf(user: { name: string; displayName: string | null }): string {
  return user.displayName || user.name;
}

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

/** Of the given owners, those who are not banned now (the "deleted user" placeholder counts as active) */
function activeOwnersOf(db: Db, ownerIds: string[]): Set<string> {
  if (ownerIds.length === 0) {
    return new Set();
  }
  const active = db.select({ id: userTable.id }).from(userTable).where(and(inArray(userTable.id, ownerIds), or(notBannedNow(), eq(userTable.id, deletedUserId)))).all();
  return new Set(active.map((row) => row.id));
}

/**
 * The entries the viewer may open, in order. Private recipes of others never count or show, and neither do public
 * recipes of banned owners, which public listings leave out too
 */
function readableEntries(ctx: Ctx, viewer: Viewer, collectionId: string): { ids: string[]; unavailable: string[]; rows: Map<string, RecipeRow> } {
  const all = entryIds(ctx.db, collectionId);
  const rows = new Map(all.length === 0 ? [] : ctx.db.select().from(recipes).where(inArray(recipes.id, all)).all().map((row) => [row.id, row]));
  const others = [...rows.values()].filter((row) => row.visibility === "public" && row.ownerId !== viewer?.id);
  const active = activeOwnersOf(ctx.db, [...new Set(others.map((row) => row.ownerId))]);
  const shown = (row: RecipeRow) => canRead(ctx, viewer, row) && (row.visibility !== "public" || row.ownerId === viewer?.id || active.has(row.ownerId));
  const ids = all.filter((id) => shown(rows.get(id)!));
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
      const members = db.select({ id: householdMembers.userId }).from(householdMembers).where(eq(householdMembers.householdId, household));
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

function summaryOf(ctx: Ctx, viewer: Viewer, row: CollectionRow, saved: boolean): { summary: CollectionSummary; entries: ReturnType<typeof readableEntries> } {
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

export function toCollectionSummary(ctx: Ctx, viewer: Viewer, row: CollectionRow): CollectionSummary {
  return summaryOf(ctx, viewer, row, isSavedBy(ctx.db, viewer?.id, row.id)).summary;
}

/** The collection with its recipes as the viewer may see them; `unavailableRecipeIds` is for the owner only */
export function toCollection(ctx: Ctx, viewer: Viewer, row: CollectionRow): Collection {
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
