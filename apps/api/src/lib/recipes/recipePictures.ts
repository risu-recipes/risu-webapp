import type { PicturePosition } from "@risu/shared/image";
import type { RecipeVisibility } from "@risu/shared/recipe";
import type { ServiceCtx } from "../../context";
import type { RecipeRow } from "../../db/schema";
import { CodedHttpException } from "../http/errors";
import { processImage } from "../images/processImage";
import { saveForOwner } from "../images/saveForOwner";
import { emitRecipeEvent } from "../webhooks/events";
import { publishRecipeChanged } from "./recipeEvents";
import { editableRow, findRecipeRow } from "./recipeRows";

/** Open devices reload the recipe and the owner's webhooks get `recipe.updated`, as for a change of the text */
function picturesChanged(ctx: ServiceCtx, row: Parameters<typeof emitRecipeEvent>[2] & { visibility: RecipeVisibility }): void {
  publishRecipeChanged(ctx, row, [row.visibility]);
  emitRecipeEvent(ctx, "recipe.updated", row);
}

/** The cover and its thumbnail, both made from the one upload */
const processedCover = (upload: Uint8Array) => Promise.all([processImage(upload, "cover"), processImage(upload, "cover-thumb")]);

async function storeCover(ctx: ServiceCtx, recipeId: string, [cover, thumb]: Uint8Array[], position?: PicturePosition): Promise<void> {
  await ctx.images.save({ kind: "cover", recipeId }, cover!, "image/webp", position);
  await ctx.images.save({ kind: "cover-thumb", recipeId }, thumb!, "image/webp");
}

/** For the import: a recipe it just made gets the picture of the file */
export async function saveRecipeCover(ctx: ServiceCtx, recipeId: string, picture: Uint8Array, position?: PicturePosition): Promise<void> {
  await storeCover(ctx, recipeId, await processedCover(picture), position);
}

/** For the import, like `saveRecipeCover` */
export async function saveRecipeStepPicture(ctx: ServiceCtx, recipeId: string, stepId: string, picture: Uint8Array): Promise<void> {
  await ctx.images.save({ kind: "step", recipeId, stepId }, await processImage(picture, "step"), "image/webp");
}

export async function setCover(ctx: ServiceCtx, viewer: { id: string }, recipeId: string, upload: Uint8Array): Promise<void> {
  editableRow(ctx, viewer, recipeId);
  const pictures = await processedCover(upload);
  // The recipe may have been deleted while the image was being processed; saving then would leave orphans
  const row = editableRow(ctx, viewer, recipeId);
  await saveForOwner(() => storeCover(ctx, recipeId, pictures), {
    name: "Recipe",
    exists: () => findRecipeRow(ctx.db, recipeId) !== undefined,
    removeImages: () => ctx.images.removeRecipeImages(recipeId),
  });
  picturesChanged(ctx, row);
}

export async function removeCover(ctx: ServiceCtx, viewer: { id: string }, recipeId: string): Promise<void> {
  const row = editableRow(ctx, viewer, recipeId);
  await ctx.images.remove({ kind: "cover", recipeId });
  await ctx.images.remove({ kind: "cover-thumb", recipeId });
  picturesChanged(ctx, row);
}

/** Which part of the cover shows where it is cropped */
export function setCoverPosition(ctx: ServiceCtx, viewer: { id: string }, recipeId: string, position: PicturePosition): void {
  const row = editableRow(ctx, viewer, recipeId);
  if (!ctx.images.setPosition({ kind: "cover", recipeId }, position)) {
    throw new CodedHttpException(404, "not_found", "The recipe has no cover");
  }
  picturesChanged(ctx, row);
}

type WithSteps = Pick<RecipeRow, "stepCategories">;

const hasStep = (row: WithSteps, stepId: string) => row.stepCategories.some((group) => group.steps.some((step) => step.id === stepId));

function assertStepExists(row: WithSteps, stepId: string): void {
  if (!hasStep(row, stepId)) {
    throw new CodedHttpException(404, "not_found", "Step not found");
  }
}

export async function setStepPicture(ctx: ServiceCtx, viewer: { id: string }, recipeId: string, stepId: string, upload: Uint8Array): Promise<void> {
  assertStepExists(editableRow(ctx, viewer, recipeId), stepId);
  const picture = await processImage(upload, "step");
  // Checked again: the recipe or the step may be gone by the time the picture is ready
  const row = editableRow(ctx, viewer, recipeId);
  assertStepExists(row, stepId);
  const ref = { kind: "step", recipeId, stepId } as const;
  await saveForOwner(async () => {
    await ctx.images.save(ref, picture, "image/webp");
  }, {
    name: "Step",
    exists: () => {
      const current = findRecipeRow(ctx.db, recipeId);
      return current !== undefined && hasStep(current, stepId);
    },
    // The other pictures stay, unless the whole recipe is gone
    removeImages: () => (findRecipeRow(ctx.db, recipeId) ? ctx.images.remove(ref) : ctx.images.removeRecipeImages(recipeId)),
  });
  picturesChanged(ctx, row);
}

export async function removeStepPicture(ctx: ServiceCtx, viewer: { id: string }, recipeId: string, stepId: string): Promise<void> {
  const row = editableRow(ctx, viewer, recipeId);
  assertStepExists(row, stepId);
  await ctx.images.remove({ kind: "step", recipeId, stepId });
  picturesChanged(ctx, row);
}
