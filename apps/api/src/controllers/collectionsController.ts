import type { Context } from "hono";
import type { AppContext } from "../context";
import { collectionListQuerySchema, collectionOrderSchema, createCollectionSchema, publicCollectionsQuerySchema, updateCollectionSchema } from "@risu/shared/collection";
import { currentUser } from "../lib/auth/permissions";
import { removeCollectionCover, setCollectionCover } from "../lib/collections/collectionPictures";
import { addRecipe, collectionsForRecipe, createCollection, deleteCollection, getCollection, listCollections, listPublicCollections, removeRecipe, reorderRecipes, updateCollection } from "../lib/collections/collections";
import { saveCollection, unsaveCollection } from "../lib/collections/savedCollections";
import { parseJsonBody } from "../lib/http/parseBody";
import { readUpload } from "../lib/images/readUpload";
import { viewerOf } from "../lib/recipes/permissions";

const id = (c: Context) => c.req.param("id") ?? "";

export function getCollections(ctx: AppContext) {
  return (c: Context) => c.json({ items: listCollections(ctx, currentUser(c), collectionListQuerySchema.parse(c.req.query()).source) });
}

// Open to visitors; listPublicCollections decides whether they may see public content
export function getPublicCollections(ctx: AppContext) {
  return (c: Context) => c.json(listPublicCollections(ctx, viewerOf(c), publicCollectionsQuerySchema.parse(c.req.query())));
}

export function getOneCollection(ctx: AppContext) {
  return (c: Context) => c.json(getCollection(ctx, viewerOf(c), id(c)));
}

export function postCollection(ctx: AppContext) {
  return async (c: Context) => c.json(createCollection(ctx, currentUser(c), createCollectionSchema.parse(await parseJsonBody(c))), 201);
}

export function patchCollection(ctx: AppContext) {
  return async (c: Context) => c.json(updateCollection(ctx, currentUser(c), id(c), updateCollectionSchema.parse(await parseJsonBody(c))));
}

export function removeCollection(ctx: AppContext) {
  return async (c: Context) => {
    await deleteCollection(ctx, currentUser(c), id(c));
    return c.body(null, 204);
  };
}

export function putCollectionCover(ctx: AppContext) {
  return async (c: Context) => {
    await setCollectionCover(ctx, currentUser(c), id(c), await readUpload(c.req.raw, ctx.config.storage.max_upload_mb));
    return c.json(getCollection(ctx, viewerOf(c), id(c)));
  };
}

export function deleteCollectionCover(ctx: AppContext) {
  return async (c: Context) => {
    await removeCollectionCover(ctx, currentUser(c), id(c));
    return c.json(getCollection(ctx, viewerOf(c), id(c)));
  };
}

export function putCollectionRecipe(ctx: AppContext) {
  return (c: Context) => c.json(addRecipe(ctx, currentUser(c), id(c), c.req.param("recipeId") ?? ""));
}

export function deleteCollectionRecipe(ctx: AppContext) {
  return (c: Context) => {
    removeRecipe(ctx, currentUser(c), id(c), c.req.param("recipeId") ?? "");
    return c.body(null, 204);
  };
}

export function putCollectionOrder(ctx: AppContext) {
  return async (c: Context) => c.json(reorderRecipes(ctx, currentUser(c), id(c), collectionOrderSchema.parse(await parseJsonBody(c)).recipeIds));
}

export function putCollectionSave(ctx: AppContext) {
  return (c: Context) => {
    saveCollection(ctx, currentUser(c), id(c));
    return c.json(getCollection(ctx, viewerOf(c), id(c)));
  };
}

export function deleteCollectionSave(ctx: AppContext) {
  return (c: Context) => {
    unsaveCollection(ctx, currentUser(c), id(c));
    return c.body(null, 204);
  };
}

export function getRecipeCollections(ctx: AppContext) {
  return (c: Context) => c.json({ items: collectionsForRecipe(ctx, currentUser(c), id(c)) });
}
