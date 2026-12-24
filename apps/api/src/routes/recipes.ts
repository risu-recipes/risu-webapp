import type { AppContext } from "../context";
import type { AppEnv } from "../lib/auth/types";
import { Hono } from "hono";
import { getRecipeCollections } from "../controllers/collectionsController";
import { postBatchCategories, postBatchCollections, postBatchDelete, postBatchLabels, postBatchRead, postBatchVisibility } from "../controllers/recipeBatchController";
import { deleteCover, deleteRating, deleteSave, deleteStepPicture, getCooked, getOneRecipe, getRecipes, postCooked, postCopy, postImportUrl, postRecipe, putCover, putCoverPosition, putLabels, putRating, putRecipe, putSave, putStepPicture, removeCooked, removeRecipe } from "../controllers/recipesController";
import { deleteShareLink, getShareLinks, postShareLink } from "../controllers/shareLinksController";
import { requireUser } from "../lib/auth/permissions";
import { jsonBodyLimit } from "../lib/http/jsonBodyLimit";
import { limitPerUser, limitVisitors } from "../lib/http/rateLimit";
import { configuredRateLimits, rateLimits } from "../lib/http/rateLimits";

export function recipeRoutes(ctx: AppContext) {
  return new Hono<AppEnv>()
    .get("/", limitVisitors(ctx), getRecipes(ctx))
    .post("/", requireUser, postRecipe(ctx))
    .post("/import-url", requireUser, jsonBodyLimit(4096), limitPerUser(ctx, "recipeImportUrl", rateLimits.recipeImportUrl), postImportUrl(ctx))
    .post("/batch/read", requireUser, postBatchRead(ctx))
    .post("/batch/labels", requireUser, postBatchLabels(ctx))
    .post("/batch/categories", requireUser, postBatchCategories(ctx))
    .post("/batch/collections", requireUser, postBatchCollections(ctx))
    .post("/batch/visibility", requireUser, postBatchVisibility(ctx))
    .post("/batch/delete", requireUser, postBatchDelete(ctx))
    .get("/:id", limitVisitors(ctx), getOneRecipe(ctx))
    .put("/:id", requireUser, putRecipe(ctx))
    .delete("/:id", requireUser, removeRecipe(ctx))
    .get("/:id/cooked", requireUser, getCooked(ctx))
    .post("/:id/cooked", requireUser, postCooked(ctx))
    .delete("/:id/cooked/:eventId", requireUser, removeCooked(ctx))
    .put("/:id/labels", requireUser, putLabels(ctx))
    .put("/:id/save", requireUser, putSave(ctx))
    .delete("/:id/save", requireUser, deleteSave(ctx))
    .put("/:id/rating", requireUser, putRating(ctx))
    .delete("/:id/rating", requireUser, deleteRating(ctx))
    .get("/:id/collections", requireUser, getRecipeCollections(ctx))
    .get("/:id/share-links", requireUser, getShareLinks(ctx))
    .post("/:id/share-links", requireUser, postShareLink(ctx))
    .delete("/:id/share-links/:linkId", requireUser, deleteShareLink(ctx))
    .post("/:id/copy", requireUser, postCopy(ctx))
    .put("/:id/cover", requireUser, limitPerUser(ctx, "upload", configuredRateLimits(ctx.config).upload), putCover(ctx))
    .put("/:id/cover/position", requireUser, putCoverPosition(ctx))
    .delete("/:id/cover", requireUser, deleteCover(ctx))
    .put("/:id/steps/:stepId/picture", requireUser, limitPerUser(ctx, "upload", configuredRateLimits(ctx.config).upload), putStepPicture(ctx))
    .delete("/:id/steps/:stepId/picture", requireUser, deleteStepPicture(ctx));
}
