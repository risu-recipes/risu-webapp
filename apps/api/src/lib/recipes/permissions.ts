import type { DbConfigCtx } from "../../context";
import type { Viewer } from "../auth/permissions";
import type { SharedItem } from "../permissions/reader";
import { CodedHttpException } from "../http/errors";
import { canRead } from "../permissions/reader";

export function canEdit(viewer: Viewer, recipe: SharedItem): boolean {
  return viewer !== null && viewer.id === recipe.ownerId;
}

/** The recipe must already be known readable (so Household means same household) */
export function canLabel(viewer: Viewer, recipe: SharedItem, saved = false): boolean {
  return viewer !== null && (viewer.id === recipe.ownerId || saved || recipe.visibility === "household");
}

/** 404 so it does not reveal that the recipe exists */
export function assertCanRead(ctx: DbConfigCtx, viewer: Viewer, recipe: SharedItem | undefined): asserts recipe is SharedItem {
  if (!recipe || !canRead(ctx, viewer, recipe)) {
    throw new CodedHttpException(404, "not_found", "Recipe not found");
  }
}

/** Only for recipes the viewer can read: 403 unless they own it */
export function assertCanEdit(viewer: Viewer, recipe: SharedItem): void {
  if (!canEdit(viewer, recipe)) {
    throw new CodedHttpException(403, "forbidden", "Only the owner can change this recipe");
  }
}

/** Only for recipes the viewer can read: 403 unless they may label it (see `canLabel`) */
export function assertCanLabel(viewer: Viewer, recipe: SharedItem, saved = false): void {
  if (!canLabel(viewer, recipe, saved)) {
    throw new CodedHttpException(403, "forbidden", "You can only label your own, your saved and your household's recipes");
  }
}
