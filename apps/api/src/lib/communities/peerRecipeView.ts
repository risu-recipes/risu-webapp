import type { CommunityRecipe, CommunityRecipeMeta, CommunityServer } from "@risu/shared/community";
import type { PeerRecipe } from "@risu/shared/peer";
import type { DbCtx } from "../../context";
import type { Db } from "../../db/connection";
import type { Viewer } from "../auth/permissions";
import { categories } from "../../db/schema";
import { categoryAliases } from "../categories/defaultCategories";
import { getCatalog } from "../foods/catalog";
import { recipeFoodFields } from "../foods/recipeNutrition";
import { ownCopiesOf } from "../recipes/ownCopies";

/** This server's categories by the names other servers may have for them */
export function localCategories(db: Db) {
  const rows = db.select({ id: categories.id, name: categories.name }).from(categories).all().map((row) => ({ id: row.id, aliases: categoryAliases(row.name) }));
  const idOf = (name: string) => rows.find(({ aliases }) => aliases.includes(name.trim().toLowerCase()))?.id;
  return {
    /** Lower case; none for a category that does not exist */
    namesOf: (id: string): string[] => rows.find((row) => row.id === id)?.aliases ?? [],
    /** The ones there are here, and the names of the others */
    match(names: string[]): Pick<CommunityRecipeMeta, "categoryIds" | "otherCategories"> {
      const ids = names.map(idOf);
      return { categoryIds: [...new Set(ids.filter((id) => id !== undefined))], otherCategories: names.filter((_, index) => ids[index] === undefined) };
    },
  };
}

/** Where the browser finds the pictures: on this server, which asks for them (see `communityPicture`) */
export function peerImageUrls(key: string, info: { id: string; hasCover: boolean; stepPictureIds: string[]; imageVersion: number }) {
  const base = `/api/v1/communities/servers/${key}/recipes/${encodeURIComponent(info.id)}/images`;
  const version = `?v=${info.imageVersion}`;
  return {
    coverUrl: info.hasCover ? `${base}/cover${version}` : null,
    coverThumbUrl: info.hasCover ? `${base}/cover-thumb${version}` : null,
    stepPictureUrls: Object.fromEntries(info.stepPictureIds.map((stepId) => [stepId, `${base}/steps/${encodeURIComponent(stepId)}${version}`])),
  };
}

export function toCommunityRecipe(ctx: DbCtx, viewer: Viewer, server: CommunityServer, recipe: PeerRecipe): CommunityRecipe {
  const { categories: names, hasCover: _hasCover, stepPictureIds: _stepPictureIds, imageVersion: _imageVersion, ownerName, ...fields } = recipe;
  return {
    ...fields,
    server,
    ownerName,
    myCopyId: ownCopiesOf(ctx.db, viewer, [{ peerKey: server.key, recipeId: recipe.id }])({ peerKey: server.key, recipeId: recipe.id }),
    owner: { displayName: ownerName },
    totalTime: recipe.prepTime + recipe.cookingTime,
    ...localCategories(ctx.db).match(names),
    ...peerImageUrls(server.key, recipe),
    // Matched here: the other server's own foods mean nothing to this one
    ...recipeFoodFields(getCatalog(ctx), recipe),
  };
}
