import type { DbConfigCtx } from "../../context";
import type { Viewer } from "../recipes/permissions";
import { canReadCollection, findCollection } from "../collections/collectionAccess";
import { readSettings } from "../instance/settings";
import { canRead } from "../recipes/permissions";
import { findRecipeRow } from "../recipes/recipeRows";

export type ImageTarget = { recipeId: string } | { avatarOfUser: string } | { collectionId: string };

/**
 * The one place that decides who may load an image: a recipe's images follow the recipe's permissions, a
 * collection's cover the collection's, avatars are for signed-in users and, while public content is on, for visitors.
 * Share links (phase 5) will pass their token in here as a second way to read a recipe's images.
 */
export function canReadImage(ctx: DbConfigCtx, viewer: Viewer, target: ImageTarget): boolean {
  if ("recipeId" in target) {
    const recipe = findRecipeRow(ctx.db, target.recipeId);
    return recipe !== undefined && canRead(ctx, viewer, recipe);
  }
  if ("collectionId" in target) {
    const collection = findCollection(ctx.db, target.collectionId);
    return collection !== undefined && canReadCollection(ctx, viewer, collection);
  }
  return viewer !== null || readSettings(ctx).publicContent;
}
