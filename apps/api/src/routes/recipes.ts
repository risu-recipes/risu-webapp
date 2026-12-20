import type { AppContext } from "../context";
import type { AppEnv } from "../lib/auth/types";
import { Hono } from "hono";
import { getRecipeCollections } from "../controllers/collectionsController";
import { deleteCover, deleteRating, deleteSave, deleteStepPicture, getCooked, getOneRecipe, getRecipes, postCooked, postCopy, postImportUrl, postRecipe, putCover, putLabels, putRating, putRecipe, putSave, putStepPicture, removeCooked, removeRecipe } from "../controllers/recipesController";
import { deleteShareLink, getShareLinks, postShareLink } from "../controllers/shareLinksController";
import { requireUser } from "../lib/auth/permissions";
import { configuredRateLimits, rateLimits } from "../lib/auth/rateLimits";
import { jsonBodyLimit } from "../lib/http/jsonBodyLimit";
import { limitPerUser } from "../lib/http/rateLimit";

// A long recipe is a few dozen KB; pictures go through their own upload routes
const recipeBodyLimit = jsonBodyLimit(1024 * 1024);

export function recipeRoutes(ctx: AppContext) {
  return new Hono<AppEnv>()
    .get("/", getRecipes(ctx))
    .post("/", requireUser, recipeBodyLimit, postRecipe(ctx))
    .post("/import-url", requireUser, jsonBodyLimit(4096), limitPerUser(ctx, "recipeImportUrl", rateLimits.recipeImportUrl), postImportUrl(ctx))
    .get("/:id", getOneRecipe(ctx))
    .put("/:id", requireUser, recipeBodyLimit, putRecipe(ctx))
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
    .delete("/:id/cover", requireUser, deleteCover(ctx))
    .put("/:id/steps/:stepId/picture", requireUser, limitPerUser(ctx, "upload", configuredRateLimits(ctx.config).upload), putStepPicture(ctx))
    .delete("/:id/steps/:stepId/picture", requireUser, deleteStepPicture(ctx));
}
