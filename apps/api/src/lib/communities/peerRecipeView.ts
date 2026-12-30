import type { CommunityRecipe, CommunityRecipeMeta, CommunityServer } from "@risu/shared/community";
import type { PeerRecipe } from "@risu/shared/peer";
import type { DbCtx } from "../../context";
import type { Db } from "../../db/connection";
import type { Viewer } from "../auth/permissions";
import { isSourceKey } from "@risu/shared/source";
import { categories } from "../../db/schema";
import { categoryAliases } from "../categories/defaultCategories";
import { getCatalog } from "../foods/catalog";
import { unsuitableForViewer } from "../foods/dietaryNeeds";
import { recipeFoodFields } from "../foods/recipeNutrition";
import { ownCopiesOf } from "../recipes/ownCopies";

export function localCategories(db: Db) {
  const rows = db.select({ id: categories.id, name: categories.name }).from(categories).all().map((row) => ({ id: row.id, aliases: categoryAliases(row.name) }));
  const idOf = (name: string) => rows.find(({ aliases }) => aliases.includes(name.trim().toLowerCase()))?.id;
  return {
    /** Lower case; empty for unknown ids */
    namesOf: (id: string): string[] => rows.find((row) => row.id === id)?.aliases ?? [],
    /** Local ids, plus names with no local category */
    match(names: string[]): Pick<CommunityRecipeMeta, "categoryIds" | "otherCategories"> {
      const ids = names.map(idOf);
      return { categoryIds: [...new Set(ids.filter((id) => id !== undefined))], otherCategories: names.filter((_, index) => ids[index] === undefined) };
    },
  };
}

const imagesOf = (key: string, id: string) => `/api/v1/${isSourceKey(key) ? "sources" : "communities/servers"}/${key}/recipes/${encodeURIComponent(id)}/images`;

/** Served via this server (`communityPicture`, `sourcePicture`) */
export function peerImageUrls(key: string, info: { id: string; hasCover: boolean; stepPictureIds: string[]; imageVersion: number }, base = imagesOf(key, info.id)) {
  const version = `?v=${info.imageVersion}`;
  return {
    coverUrl: info.hasCover ? `${base}/cover${version}` : null,
    coverThumbUrl: info.hasCover ? `${base}/cover-thumb${version}` : null,
    stepPictureUrls: Object.fromEntries(info.stepPictureIds.map((stepId) => [stepId, `${base}/steps/${encodeURIComponent(stepId)}${version}`])),
  };
}

export function toCommunityRecipe(ctx: DbCtx, viewer: Viewer, server: CommunityServer, recipe: PeerRecipe, { originalUrl = null, images }: { originalUrl?: string | null; images?: string } = {}): CommunityRecipe {
  const catalog = getCatalog(ctx);
  const { categories: names, hasCover: _hasCover, stepPictureIds: _stepPictureIds, imageVersion: _imageVersion, ownerName, ...fields } = recipe;
  return {
    ...fields,
    server,
    originalUrl,
    ownerName,
    myCopyId: ownCopiesOf(ctx.db, viewer, [{ peerKey: server.key, recipeId: recipe.id }])({ peerKey: server.key, recipeId: recipe.id }),
    owner: { displayName: ownerName },
    totalTime: recipe.prepTime + recipe.cookingTime,
    ...localCategories(ctx.db).match(names),
    ...peerImageUrls(server.key, recipe, images),
    // Matched here: foreign food ids mean nothing
    ...recipeFoodFields(catalog, recipe),
    unsuitable: unsuitableForViewer(ctx, viewer, catalog)(recipe),
  };
}
