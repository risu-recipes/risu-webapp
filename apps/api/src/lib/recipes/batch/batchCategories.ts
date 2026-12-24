import type { BatchLinks, BatchLinksResult } from "@risu/shared/recipeBatch";
import type { ServiceCtx } from "../../../context";
import type { Tx } from "../../../db/connection";
import { recipeLimits } from "@risu/shared/recipe";
import { and, count, eq, gt, inArray } from "drizzle-orm";
import { recipeCategories } from "../../../db/schema";
import { CodedHttpException } from "../../http/errors";
import { emitRecipeEvents } from "../../webhooks/events";
import { publishRecipesChanged } from "../recipeEvents";
import { assertCategoriesExist } from "../recipeLinks";
import { editableHeads } from "../recipeRows";
import { changeLinks, idsIn } from "./changeLinks";
import { markUpdated } from "./markUpdated";

function assertCategoryLimit(tx: Tx, recipeIds: string[]): void {
  const over = tx
    .select({ id: recipeCategories.recipeId })
    .from(recipeCategories)
    .where(inArray(recipeCategories.recipeId, recipeIds))
    .groupBy(recipeCategories.recipeId)
    .having(gt(count(), recipeLimits.categories))
    .get();
  if (over) {
    throw new CodedHttpException(400, "validation_failed", `A recipe has at most ${recipeLimits.categories} categories`);
  }
}

/** Puts many of the viewer's own recipes into categories and takes them out of others, all or nothing */
export function batchCategories(ctx: ServiceCtx, viewer: { id: string }, changes: BatchLinks): BatchLinksResult {
  const heads = editableHeads(ctx, viewer, idsIn(changes.add, changes.remove));
  assertCategoriesExist(ctx.db, changes.add.map((change) => change.id));
  const { result, changedIds } = ctx.db.transaction((tx) => {
    const rowsOf = (categoryId: string, ids: string[]) => and(eq(recipeCategories.categoryId, categoryId), inArray(recipeCategories.recipeId, ids));
    const links = changeLinks({
      holding: (categoryId, ids) => tx.select({ id: recipeCategories.recipeId }).from(recipeCategories).where(rowsOf(categoryId, ids)).all().map((row) => row.id),
      add: (categoryId, ids) => void tx.insert(recipeCategories).values(ids.map((recipeId) => ({ recipeId, categoryId }))).run(),
      remove: (categoryId, ids) => void tx.delete(recipeCategories).where(rowsOf(categoryId, ids)).run(),
    }, changes);
    const ids = idsIn(links.added, links.removed);
    assertCategoryLimit(tx, ids);
    markUpdated(tx, ids);
    return { result: links, changedIds: new Set(ids) };
  });
  const changed = heads.filter((head) => changedIds.has(head.id));
  publishRecipesChanged(ctx, viewer.id, changed.map(({ id, visibility }) => ({ id, visibilities: [visibility] })));
  emitRecipeEvents(ctx, "recipe.updated", viewer.id, changed);
  return result;
}
