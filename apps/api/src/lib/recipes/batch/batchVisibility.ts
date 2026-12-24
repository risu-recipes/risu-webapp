import type { RecipeVisibility } from "@risu/shared/recipe";
import type { BatchVisibility, BatchVisibilityResult } from "@risu/shared/recipeBatch";
import type { ServiceCtx } from "../../../context";
import type { RecipeHead } from "../recipeRows";
import { recipeVisibilities } from "@risu/shared/recipe";
import { inArray } from "drizzle-orm";
import { recipes } from "../../../db/schema";
import { emitRecipeEvents } from "../../webhooks/events";
import { publishRecipesChanged } from "../recipeEvents";
import { editableHeads } from "../recipeRows";
import { refreshSavedTitles } from "../saved";
import { idsIn } from "./changeLinks";
import { markUpdated } from "./markUpdated";

/** Sets who can see many of the viewer's own recipes, all or nothing */
export function batchVisibility(ctx: ServiceCtx, viewer: { id: string }, { changes }: BatchVisibility): BatchVisibilityResult {
  const heads = editableHeads(ctx, viewer, idsIn(changes));
  const wanted = new Map<string, RecipeVisibility>(changes.flatMap(({ visibility, recipeIds }) => recipeIds.map((id) => [id, visibility] as const)));
  const after = (head: RecipeHead) => wanted.get(head.id)!;
  const changed = heads.filter((head) => after(head) !== head.visibility);
  const idsWhere = (visibilityOf: (head: RecipeHead) => RecipeVisibility, visibility: RecipeVisibility) => changed.filter((head) => visibilityOf(head) === visibility).map((head) => head.id);
  ctx.db.transaction((tx) => {
    for (const visibility of recipeVisibilities) {
      tx.update(recipes).set({ visibility }).where(inArray(recipes.id, idsWhere(after, visibility))).run();
    }
    markUpdated(tx, changed.map((head) => head.id));
    // Those who saved a recipe see the current title again once it is public
    refreshSavedTitles(tx, idsWhere(after, "public"));
  });
  publishRecipesChanged(ctx, viewer.id, changed.map((head) => ({ id: head.id, visibilities: [head.visibility, after(head)] })));
  emitRecipeEvents(ctx, "recipe.updated", viewer.id, changed.map((head) => ({ ...head, visibility: after(head) })));
  const before = recipeVisibilities.map((visibility) => ({ visibility, recipeIds: idsWhere((head) => head.visibility, visibility) }));
  return { before: before.filter((change) => change.recipeIds.length > 0) };
}
