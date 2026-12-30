import type { ErrorCode } from "@risu/shared/errors";
import type { PeerRecipe } from "@risu/shared/peer";
import type { Recipe } from "@risu/shared/recipe";
import type { ServiceCtx } from "../../context";
import { eq } from "drizzle-orm";
import { recipes } from "../../db/schema";
import { localCategories } from "../communities/peerRecipeView";
import { CodedHttpException } from "../http/errors";
import { emitRecipeEvent } from "../webhooks/events";
import { publishRecipeChanged } from "./recipeEvents";
import { saveRecipeCover, saveRecipeStepPicture } from "./recipePictures";
import { findRecipeRow } from "./recipeRows";
import { insertImportedRecipe } from "./recipes";
import { getRecipe } from "./recipeView";

/** `cover` or `steps/<id>`; null when there is none */
export type LoadPicture = (picture: string) => Promise<Uint8Array | null>;

/** The copy does without unreadable pictures */
const unreadablePicture = new Set<ErrorCode>(["unsupported_image", "image_too_large"]);

async function copyPicture(load: LoadPicture, picture: string, save: (bytes: Uint8Array) => Promise<void>): Promise<void> {
  const bytes = await load(picture);
  try {
    if (bytes) await save(bytes);
  } catch (error) {
    if (!(error instanceof CodedHttpException) || !unreadablePicture.has(error.code)) throw error;
  }
}

async function copyPictures(ctx: ServiceCtx, recipe: PeerRecipe, copyId: string, load: LoadPicture): Promise<void> {
  if (recipe.hasCover) {
    await copyPicture(load, "cover", (bytes) => saveRecipeCover(ctx, copyId, bytes, recipe.coverPosition));
  }
  const steps = new Set(recipe.stepCategories.flatMap((group) => group.steps.map((step) => step.id)));
  for (const stepId of recipe.stepPictureIds.filter((id) => steps.has(id))) {
    await copyPicture(load, `steps/${stepId}`, (bytes) => saveRecipeStepPicture(ctx, copyId, stepId, bytes));
  }
}

/** Private copy of a recipe from elsewhere (`peerKey`), like `copyRecipe`; removed again when `load` throws */
export async function copyPeerRecipe(ctx: ServiceCtx, viewer: { id: string }, peerKey: string, original: PeerRecipe, load: LoadPicture): Promise<Recipe> {
  const { categoryIds } = localCategories(ctx.db).match(original.categories);
  // Set origin first so Discover sees the copy while pictures load
  const origin = { basedOnRecipeId: original.id, basedOnPeerKey: peerKey, basedOnTitle: original.title, basedOnOwnerName: original.ownerName };
  const { id } = insertImportedRecipe(ctx, viewer.id, { ...original, visibility: "private", rating: null, categoryIds }, new Date(), origin);
  try {
    await copyPictures(ctx, original, id, load);
  } catch (error) {
    ctx.db.delete(recipes).where(eq(recipes.id, id)).run();
    await ctx.images.removeRecipeImages(id);
    throw error;
  }
  const copy = findRecipeRow(ctx.db, id);
  if (!copy) {
    // Deleted while the pictures came in
    await ctx.images.removeRecipeImages(id);
    throw new CodedHttpException(404, "not_found", "Recipe not found");
  }
  publishRecipeChanged(ctx, copy, ["private"]);
  emitRecipeEvent(ctx, "recipe.created", copy);
  return getRecipe(ctx, viewer, id);
}
