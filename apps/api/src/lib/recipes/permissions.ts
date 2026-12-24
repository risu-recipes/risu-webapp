import type { DbConfigCtx } from "../../context";
import type { Viewer } from "../auth/permissions";
import type { SharedItem } from "../permissions/reader";
import { CodedHttpException } from "../http/errors";
import { canRead } from "../permissions/reader";

export function canEdit(viewer: Viewer, recipe: SharedItem): boolean {
  return viewer !== null && viewer.id === recipe.ownerId;
}

/**
 * Whether the viewer may put their personal labels on the recipe: their own, one they have saved
 * (`saved`, which the caller looks up) or a Household recipe of their household. The recipe is already known to be
 * readable, so for a Household recipe that means the viewer is in the owner's household.
 */
export function canLabel(viewer: Viewer, recipe: SharedItem, saved = false): boolean {
  return viewer !== null && (viewer.id === recipe.ownerId || saved || recipe.visibility === "household");
}

/** 404 for what the viewer may not read, so the answer does not reveal that it exists */
export function assertCanRead(ctx: DbConfigCtx, viewer: Viewer, recipe: SharedItem | undefined): asserts recipe is SharedItem {
  if (!recipe || !canRead(ctx, viewer, recipe)) {
    throw new CodedHttpException(404, "not_found", "Recipe not found");
  }
}

/** For recipes the viewer can read: 403 unless they own it */
export function assertCanEdit(viewer: Viewer, recipe: SharedItem): void {
  if (!canEdit(viewer, recipe)) {
    throw new CodedHttpException(403, "forbidden", "Only the owner can change this recipe");
  }
}

/** For recipes the viewer can read: 403 unless they may label it (see `canLabel`) */
export function assertCanLabel(viewer: Viewer, recipe: SharedItem, saved = false): void {
  if (!canLabel(viewer, recipe, saved)) {
    throw new CodedHttpException(403, "forbidden", "You can only label your own, your saved and your household's recipes");
  }
}
