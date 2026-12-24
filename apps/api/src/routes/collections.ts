import type { AppContext } from "../context";
import type { AppEnv } from "../lib/auth/types";
import { Hono } from "hono";
import { deleteCollectionCover, deleteCollectionRecipe, deleteCollectionSave, getCollectionContents, getCollections, getOneCollection, getPublicCollections, patchCollection, postCollection, postCollectionsDelete, postCollectionsVisibility, putCollectionCover, putCollectionCoverPosition, putCollectionOrder, putCollectionRecipe, putCollectionSave, removeCollection } from "../controllers/collectionsController";
import { requireUser } from "../lib/auth/permissions";
import { limitPerUser, limitVisitors } from "../lib/http/rateLimit";
import { configuredRateLimits } from "../lib/http/rateLimits";

export function collectionRoutes(ctx: AppContext) {
  return new Hono<AppEnv>()
    .get("/", requireUser, getCollections(ctx))
    .post("/", requireUser, postCollection(ctx))
    .get("/contents", requireUser, getCollectionContents(ctx))
    .post("/batch/visibility", requireUser, postCollectionsVisibility(ctx))
    .post("/batch/delete", requireUser, postCollectionsDelete(ctx))
    .get("/public", limitVisitors(ctx), getPublicCollections(ctx))
    .get("/:id", limitVisitors(ctx), getOneCollection(ctx))
    .patch("/:id", requireUser, patchCollection(ctx))
    .delete("/:id", requireUser, removeCollection(ctx))
    .put("/:id/cover", requireUser, limitPerUser(ctx, "upload", configuredRateLimits(ctx.config).upload), putCollectionCover(ctx))
    .put("/:id/cover/position", requireUser, putCollectionCoverPosition(ctx))
    .delete("/:id/cover", requireUser, deleteCollectionCover(ctx))
    .put("/:id/recipes/:recipeId", requireUser, putCollectionRecipe(ctx))
    .delete("/:id/recipes/:recipeId", requireUser, deleteCollectionRecipe(ctx))
    .put("/:id/order", requireUser, putCollectionOrder(ctx))
    .put("/:id/save", requireUser, putCollectionSave(ctx))
    .delete("/:id/save", requireUser, deleteCollectionSave(ctx));
}
