import type { RecipeVisibility } from "@risu/shared/recipe";
import type { AppContext } from "../../context";
import { CodedHttpException } from "../http/errors";
import { processImage } from "../images/processImage";
import { emitRecipeEvent } from "../webhooks/events";
import { assertCanEdit } from "./permissions";
import { publishRecipeChanged } from "./recipeEvents";
import { readableRow } from "./recipeRows";

type Ctx = Pick<AppContext, "db" | "config" | "images" | "live" | "webhooks">;

function editableRow(ctx: Ctx, viewer: { id: string }, recipeId: string) {
  const row = readableRow(ctx, viewer, recipeId);
  assertCanEdit(viewer, row);
  return row;
}

/** Open devices reload the recipe and the owner's webhooks get `recipe.updated`, as for a change of the text */
function picturesChanged(ctx: Ctx, row: Parameters<typeof emitRecipeEvent>[2] & { visibility: RecipeVisibility }): void {
  publishRecipeChanged(ctx, row, [row.visibility]);
  emitRecipeEvent(ctx, "recipe.updated", row);
}

/** Stores the cover and its thumbnail, both made from the one upload */
export async function setCover(ctx: Ctx, viewer: { id: string }, recipeId: string, upload: Uint8Array): Promise<void> {
  editableRow(ctx, viewer, recipeId);
  const [cover, thumb] = await Promise.all([processImage(upload, "cover"), processImage(upload, "cover-thumb")]);
  // The recipe may have been deleted while the image was being processed; saving then would leave orphans
  const row = editableRow(ctx, viewer, recipeId);
  await ctx.images.save({ kind: "cover", recipeId }, cover, "image/webp");
  await ctx.images.save({ kind: "cover-thumb", recipeId }, thumb, "image/webp");
  picturesChanged(ctx, row);
}

export async function removeCover(ctx: Ctx, viewer: { id: string }, recipeId: string): Promise<void> {
  const row = editableRow(ctx, viewer, recipeId);
  await ctx.images.remove({ kind: "cover", recipeId });
  await ctx.images.remove({ kind: "cover-thumb", recipeId });
  picturesChanged(ctx, row);
}

function assertStepExists(row: { stepCategories: { steps: { id: string }[] }[] }, stepId: string): void {
  if (!row.stepCategories.some((group) => group.steps.some((step) => step.id === stepId))) {
    throw new CodedHttpException(404, "not_found", "Step not found");
  }
}

export async function setStepPicture(ctx: Ctx, viewer: { id: string }, recipeId: string, stepId: string, upload: Uint8Array): Promise<void> {
  assertStepExists(editableRow(ctx, viewer, recipeId), stepId);
  const picture = await processImage(upload, "step");
  // Checked again: the recipe or the step may be gone by the time the picture is ready
  const row = editableRow(ctx, viewer, recipeId);
  assertStepExists(row, stepId);
  await ctx.images.save({ kind: "step", recipeId, stepId }, picture, "image/webp");
  picturesChanged(ctx, row);
}

export async function removeStepPicture(ctx: Ctx, viewer: { id: string }, recipeId: string, stepId: string): Promise<void> {
  const row = editableRow(ctx, viewer, recipeId);
  assertStepExists(row, stepId);
  await ctx.images.remove({ kind: "step", recipeId, stepId });
  picturesChanged(ctx, row);
}
