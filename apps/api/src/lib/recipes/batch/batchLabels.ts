import type { BatchLinks, BatchLinksResult } from "@risu/shared/recipeBatch";
import type { ServiceCtx } from "../../../context";
import { and, eq, inArray } from "drizzle-orm";
import { userRecipeLabels } from "../../../db/schema";
import { tellDevices } from "../../live/tellDevices";
import { assertCanLabel } from "../permissions";
import { assertLabelsExist } from "../recipeLinks";
import { readableHeads } from "../recipeRows";
import { savedIdsOf } from "../saved";
import { changeLinks, idsIn } from "./changeLinks";

/** Puts the viewer's own labels on many recipes and takes others off, all or nothing */
export function batchLabels(ctx: ServiceCtx, viewer: { id: string }, changes: BatchLinks): BatchLinksResult {
  const recipeIds = idsIn(changes.add, changes.remove);
  const saved = savedIdsOf(ctx.db, viewer.id, recipeIds);
  readableHeads(ctx, viewer, recipeIds).forEach((head) => assertCanLabel(viewer, head, saved.has(head.id)));
  assertLabelsExist(ctx.db, changes.add.map((change) => change.id));
  const result = ctx.db.transaction((tx) => {
    const rowsOf = (labelId: string, ids: string[]) => and(eq(userRecipeLabels.userId, viewer.id), eq(userRecipeLabels.labelId, labelId), inArray(userRecipeLabels.recipeId, ids));
    return changeLinks({
      holding: (labelId, ids) => tx.select({ id: userRecipeLabels.recipeId }).from(userRecipeLabels).where(rowsOf(labelId, ids)).all().map((row) => row.id),
      add: (labelId, ids) => void tx.insert(userRecipeLabels).values(ids.map((recipeId) => ({ userId: viewer.id, recipeId, labelId }))).run(),
      remove: (labelId, ids) => void tx.delete(userRecipeLabels).where(rowsOf(labelId, ids)).run(),
    }, changes);
  });
  if (result.added.length + result.removed.length > 0) {
    // Only the user's other devices care: nobody else sees these labels
    tellDevices(ctx, { userIds: [viewer.id] }, { resource: "recipe" });
  }
  return result;
}
