import type { BatchDeleteResult } from "@risu/shared/recipeBatch";
import type { ServiceCtx } from "../../../context";
import { inArray } from "drizzle-orm";
import { recipes } from "../../../db/schema";
import { CodedHttpException } from "../../http/errors";
import { tellDevices } from "../../live/tellDevices";
import { closeReportsOfRecipe } from "../../reports/reports";
import { emitRecipeEvents } from "../../webhooks/events";
import { publishRecipesChanged } from "../recipeEvents";
import { readableHeads } from "../recipeRows";
import { markSavedRecipesDeleted, removeSavedEntries, savedIdsOf } from "../saved";

/**
 * Deletes the viewer's own recipes among these and takes other people's off the viewer's saved ones, all or nothing: one
 * that is neither (a household recipe) refuses the whole batch.
 */
export async function batchDelete(ctx: ServiceCtx, viewer: { id: string }, recipeIds: string[]): Promise<BatchDeleteResult> {
  const heads = readableHeads(ctx, viewer, recipeIds);
  const own = heads.filter((head) => head.ownerId === viewer.id);
  const ownIds = own.map((head) => head.id);
  const others = heads.filter((head) => head.ownerId !== viewer.id).map((head) => head.id);
  const saved = savedIdsOf(ctx.db, viewer.id, others);
  if (!others.every((id) => saved.has(id))) {
    throw new CodedHttpException(403, "forbidden", "You can only delete your own recipes and remove the ones you saved");
  }
  ctx.db.transaction((tx) => {
    markSavedRecipesDeleted(tx, ownIds);
    tx.delete(recipes).where(inArray(recipes.id, ownIds)).run();
    removeSavedEntries(tx, viewer.id, others);
  });
  ownIds.forEach((id) => closeReportsOfRecipe(ctx, id));
  if (own.length > 0) {
    publishRecipesChanged(ctx, viewer.id, own.map(({ id, visibility }) => ({ id, visibilities: [visibility] })), { deleted: true });
  } else {
    tellDevices(ctx, { userIds: [viewer.id] }, { resource: "recipe" });
  }
  emitRecipeEvents(ctx, "recipe.deleted", viewer.id, own);
  await removePictures(ctx, ownIds);
  return { deleted: own.length, unsaved: others.length };
}

/** The recipes are gone already, so files that cannot be removed must not make the deletion look failed */
async function removePictures(ctx: ServiceCtx, recipeIds: string[]): Promise<void> {
  for (const recipeId of recipeIds) {
    await ctx.images.removeRecipeImages(recipeId).catch((error: unknown) => ctx.log.error("http", "Removing the pictures of a deleted recipe failed", { recipeId, error }));
  }
}
