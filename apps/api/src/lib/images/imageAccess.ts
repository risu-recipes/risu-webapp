import type { DbConfigCtx } from "../../context";
import type { Viewer } from "../auth/permissions";
import { findCollection } from "../collections/collectionAccess";
import { readSettings } from "../instance/settings";
import { canRead } from "../permissions/reader";
import { findRecipeRow } from "../recipes/recipeRows";

export type ImageTarget = { recipeId: string } | { avatarOfUser: string } | { collectionId: string };

/**
 * Images follow recipe or collection permissions; avatars need sign-in unless content is public. Share links
 * skip this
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
