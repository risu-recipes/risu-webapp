import type { AppContext } from "../context";
import type { AppEnv } from "../lib/auth/types";
import { Hono } from "hono";
import { deleteCollectionRecipe, deleteCollectionSave, getCollections, getOneCollection, getPublicCollections, patchCollection, postCollection, putCollectionOrder, putCollectionRecipe, putCollectionSave, removeCollection } from "../controllers/collectionsController";
import { requireUser } from "../lib/auth/permissions";

export function collectionRoutes(ctx: AppContext) {
  return new Hono<AppEnv>()
    .get("/", requireUser, getCollections(ctx))
    .post("/", requireUser, postCollection(ctx))
    .get("/public", getPublicCollections(ctx))
    .get("/:id", getOneCollection(ctx))
    .patch("/:id", requireUser, patchCollection(ctx))
    .delete("/:id", requireUser, removeCollection(ctx))
    .put("/:id/recipes/:recipeId", requireUser, putCollectionRecipe(ctx))
    .delete("/:id/recipes/:recipeId", requireUser, deleteCollectionRecipe(ctx))
    .put("/:id/order", requireUser, putCollectionOrder(ctx))
    .put("/:id/save", requireUser, putCollectionSave(ctx))
    .delete("/:id/save", requireUser, deleteCollectionSave(ctx));
}
