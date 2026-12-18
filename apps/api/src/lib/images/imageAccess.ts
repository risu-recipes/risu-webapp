import type { AppContext } from "../../context";
import type { Viewer } from "../recipes/permissions";
import { readSettings } from "../instance/settings";
import { canRead } from "../recipes/permissions";
import { findRecipeRow } from "../recipes/recipeRows";

export type ImageTarget = { recipeId: string } | { avatarOfUser: string };

/**
 * The one place that decides who may load an image: a recipe's images follow the recipe's permissions,
 * avatars are for signed-in users and, while public content is on, for visitors.
 * Share links (phase 5) will pass their token in here as a second way to read a recipe's images.
 */
export function canReadImage(ctx: Pick<AppContext, "db" | "config">, viewer: Viewer, target: ImageTarget): boolean {
  if ("recipeId" in target) {
    const recipe = findRecipeRow(ctx.db, target.recipeId);
    return recipe !== undefined && canRead(ctx, viewer, recipe);
  }
  return viewer !== null || readSettings(ctx).publicContent;
}
