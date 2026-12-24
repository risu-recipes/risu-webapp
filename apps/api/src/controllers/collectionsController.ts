import type { Context } from "hono";
import type { AppContext } from "../context";
import { collectionListQuerySchema, collectionOrderSchema, createCollectionSchema, publicCollectionsQuerySchema, updateCollectionSchema } from "@risu/shared/collection";
import { batchCollectionIdsSchema, batchCollectionVisibilitySchema } from "@risu/shared/collectionBatch";
import { picturePositionSchema } from "@risu/shared/image";
import { currentUser, viewerOf } from "../lib/auth/permissions";
import { batchCollectionVisibility, batchDeleteCollections } from "../lib/collections/batchManage";
import { removeCollectionCover, setCollectionCover, setCollectionCoverPosition } from "../lib/collections/collectionPictures";
import { addRecipe, collectionsForRecipe, createCollection, deleteCollection, getCollection, listCollections, listPublicCollections, ownCollectionContents, removeRecipe, reorderRecipes, updateCollection } from "../lib/collections/collections";
import { saveCollection, unsaveCollection } from "../lib/collections/savedCollections";
import { parseJsonBody } from "../lib/http/parseBody";
import { pathParam } from "../lib/http/pathParam";
import { readUpload } from "../lib/images/readUpload";

export function getCollections(ctx: AppContext) {
  return (c: Context) => c.json({ items: listCollections(ctx, currentUser(c), collectionListQuerySchema.parse(c.req.query()).source) });
}

export function getCollectionContents(ctx: AppContext) {
  return (c: Context) => c.json({ items: ownCollectionContents(ctx, currentUser(c)) });
}

// Open to visitors; listPublicCollections decides whether they may see public content
export function getPublicCollections(ctx: AppContext) {
  return (c: Context) => c.json(listPublicCollections(ctx, viewerOf(c), publicCollectionsQuerySchema.parse(c.req.query())));
}

export function getOneCollection(ctx: AppContext) {
  return (c: Context) => c.json(getCollection(ctx, viewerOf(c), pathParam(c, "id")));
}

export function postCollection(ctx: AppContext) {
  return async (c: Context) => c.json(createCollection(ctx, currentUser(c), createCollectionSchema.parse(await parseJsonBody(c))), 201);
}

export function patchCollection(ctx: AppContext) {
  return async (c: Context) => c.json(updateCollection(ctx, currentUser(c), pathParam(c, "id"), updateCollectionSchema.parse(await parseJsonBody(c))));
}

export function removeCollection(ctx: AppContext) {
  return async (c: Context) => {
    await deleteCollection(ctx, currentUser(c), pathParam(c, "id"));
    return c.body(null, 204);
  };
}

export function postCollectionsVisibility(ctx: AppContext) {
  return async (c: Context) => c.json(batchCollectionVisibility(ctx, currentUser(c), batchCollectionVisibilitySchema.parse(await parseJsonBody(c))));
}

export function postCollectionsDelete(ctx: AppContext) {
  return async (c: Context) => c.json(await batchDeleteCollections(ctx, currentUser(c), batchCollectionIdsSchema.parse(await parseJsonBody(c)).collectionIds));
}

export function putCollectionCover(ctx: AppContext) {
  return async (c: Context) => {
    await setCollectionCover(ctx, currentUser(c), pathParam(c, "id"), await readUpload(c.req.raw, ctx.config.storage.max_upload_mb));
    return c.json(getCollection(ctx, viewerOf(c), pathParam(c, "id")));
  };
}

export function putCollectionCoverPosition(ctx: AppContext) {
  return async (c: Context) => {
    setCollectionCoverPosition(ctx, currentUser(c), pathParam(c, "id"), picturePositionSchema.parse(await parseJsonBody(c)));
    return c.json(getCollection(ctx, viewerOf(c), pathParam(c, "id")));
  };
}

export function deleteCollectionCover(ctx: AppContext) {
  return async (c: Context) => {
    await removeCollectionCover(ctx, currentUser(c), pathParam(c, "id"));
    return c.json(getCollection(ctx, viewerOf(c), pathParam(c, "id")));
  };
}

export function putCollectionRecipe(ctx: AppContext) {
  return (c: Context) => c.json(addRecipe(ctx, currentUser(c), pathParam(c, "id"), pathParam(c, "recipeId")));
}

export function deleteCollectionRecipe(ctx: AppContext) {
  return (c: Context) => {
    removeRecipe(ctx, currentUser(c), pathParam(c, "id"), pathParam(c, "recipeId"));
    return c.body(null, 204);
  };
}

export function putCollectionOrder(ctx: AppContext) {
  return async (c: Context) => c.json(reorderRecipes(ctx, currentUser(c), pathParam(c, "id"), collectionOrderSchema.parse(await parseJsonBody(c)).recipeIds));
}

export function putCollectionSave(ctx: AppContext) {
  return (c: Context) => {
    saveCollection(ctx, currentUser(c), pathParam(c, "id"));
    return c.json(getCollection(ctx, viewerOf(c), pathParam(c, "id")));
  };
}

export function deleteCollectionSave(ctx: AppContext) {
  return (c: Context) => {
    unsaveCollection(ctx, currentUser(c), pathParam(c, "id"));
    return c.body(null, 204);
  };
}

export function getRecipeCollections(ctx: AppContext) {
  return (c: Context) => c.json({ items: collectionsForRecipe(ctx, currentUser(c), pathParam(c, "id")) });
}
