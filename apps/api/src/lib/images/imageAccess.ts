import type { DbConfigCtx } from "../../context";
import type { Viewer } from "../auth/permissions";
import { findCollection } from "../collections/collectionAccess";
import { readSettings } from "../instance/settings";
import { canRead } from "../permissions/reader";
import { findRecipeRow } from "../recipes/recipeRows";

export type ImageTarget = { recipeId: string } | { avatarOfUser: string } | { collectionId: string };

/**
 * The one place that decides who may load an image: a recipe's images follow the recipe's permissions, a
 * collection's cover the collection's, avatars are for signed-in users and, while public content is on, for visitors.
 * The images of a share link do not come through here: the token is the permission (controllers/shareLinksController.ts).
 */
export function canReadImage(ctx: DbConfigCtx, viewer: Viewer, target: ImageTarget): boolean {
  if ("recipeId" in target) {
    const recipe = findRecipeRow(ctx.db, target.recipeId);
    return recipe !== undefined && canRead(ctx, viewer, recipe);
  }
  if ("collectionId" in target) {
    const collection = findCollection(ctx.db, target.collectionId);
    return collection !== undefined && canRead(ctx, viewer, collection);
  }
  return viewer !== null || readSettings(ctx).publicContent;
}
