import type { z } from "zod";
import type { ServiceCtx } from "../../../context";
import type { CollectionRow } from "../../../db/schema";
import type { ImportRun } from "./importRun";
import { createCollectionSchema, maxCollectionRecipes } from "@risu/shared/collection";
import { eq } from "drizzle-orm";
import { collectionRecipes, collections } from "../../../db/schema";
import { publishCollectionChanged } from "../../collections/collectionEvents";
import { saveCollectionCover } from "../../collections/collectionPictures";
import { createGiveWay } from "../../jobs/giveWay";
import { savePicture } from "./importRun";
import { titleKey } from "./ownTitles";

/** Adds the recipes an existing collection does not hold yet, at its end and as far as it has room */
function addMissingRecipes(ctx: ServiceCtx, collectionId: string, recipeIds: string[]): void {
  const row = ctx.db.transaction((tx) => {
    const present = tx.select({ recipeId: collectionRecipes.recipeId, position: collectionRecipes.position }).from(collectionRecipes).where(eq(collectionRecipes.collectionId, collectionId)).all();
    const presentIds = new Set(present.map((entry) => entry.recipeId));
    const added = recipeIds.filter((recipeId) => !presentIds.has(recipeId)).slice(0, Math.max(0, maxCollectionRecipes - present.length));
    if (added.length === 0) {
      return null;
    }
    const next = present.reduce((last, entry) => Math.max(last, entry.position), -1) + 1;
    tx.insert(collectionRecipes).values(added.map((recipeId, index) => ({ collectionId, recipeId, position: next + index }))).run();
    return tx.update(collections).set({ updatedAt: new Date() }).where(eq(collections.id, collectionId)).returning().get();
  });
  if (row) {
    publishCollectionChanged(ctx, row);
  }
}

function insertCollection(ctx: ServiceCtx, ownerId: string, input: z.output<typeof createCollectionSchema>, recipeIds: string[]): CollectionRow {
  return ctx.db.transaction((tx) => {
    const created = tx.insert(collections).values({ ownerId, ...input }).returning().get();
    if (recipeIds.length > 0) {
      tx.insert(collectionRecipes).values(recipeIds.map((recipeId, position) => ({ collectionId: created.id, recipeId, position }))).run();
    }
    return created;
  });
}

/**
 * The collections of the file, private. One with the name of a collection the user already has (an earlier import of
 * the same file, or their own) is not made a second time: its recipes are added to that one instead, at the end, and
 * its picture is left alone. Only collections made new count as imported, and only they get the file's cover picture.
 */
export async function writeCollections(run: ImportRun, recipeIdOf: (key: string) => string | undefined): Promise<void> {
  const { ctx, user, bundle, summary, progress } = run;
  const owned = new Map(ctx.db.select({ id: collections.id, name: collections.name }).from(collections).where(eq(collections.ownerId, user.id)).all().map((row) => [titleKey(row.name), row.id]));
  const giveWay = createGiveWay();
  for (const collection of bundle.collections) {
    await giveWay();
    const input = createCollectionSchema.safeParse({ name: collection.name, description: collection.description, visibility: "private" });
    const recipeIds = [...new Set(collection.recipeKeys.flatMap((key) => recipeIdOf(key) ?? []))];
    const existingId = input.success ? owned.get(titleKey(input.data.name)) : undefined;
    if (existingId) {
      addMissingRecipes(ctx, existingId, recipeIds);
    }
    if (!input.success || existingId) {
      progress.pictures.done += collection.cover ? 1 : 0;
      continue;
    }
    const row = insertCollection(ctx, user.id, input.data, recipeIds.slice(0, maxCollectionRecipes));
    owned.set(titleKey(row.name), row.id);
    if (collection.cover) {
      await savePicture(run, collection.cover, (bytes) => saveCollectionCover(ctx, row.id, bytes, collection.coverPosition));
    }
    publishCollectionChanged(ctx, row);
    summary.imported.collections++;
  }
}
