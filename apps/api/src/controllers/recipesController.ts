import type { Context } from "hono";
import type { AppContext } from "../context";
import { Buffer } from "node:buffer";
import { picturePositionSchema } from "@risu/shared/image";
import { recipeLabelsSchema } from "@risu/shared/label";
import { cookedInputSchema, importUrlInputSchema, ratingInputSchema, recipeBaseSchema, recipeCreateSchema, recipeInputSchema, recipeListQuerySchema } from "@risu/shared/recipe";
import { currentUser, viewerOf } from "../lib/auth/permissions";
import { parseJsonBody } from "../lib/http/parseBody";
import { pathParam } from "../lib/http/pathParam";
import { sendRevalidatedJson } from "../lib/http/revalidatedJson";
import { readUpload } from "../lib/images/readUpload";
import { createRecipeImporter } from "../lib/imports/fromLink/createRecipeImporter";
import { deleteCooked, listCooked, logCooked } from "../lib/recipes/cooked";
import { copyRecipe } from "../lib/recipes/copy";
import { keepStepIds } from "../lib/recipes/keepStepIds";
import { listLibrary, wholeLibrary } from "../lib/recipes/library";
import { rateRecipe, unrateRecipe } from "../lib/recipes/ratings";
import { listRecipes } from "../lib/recipes/recipeList";
import { removeCover, removeStepPicture, setCover, setCoverPosition, setStepPicture } from "../lib/recipes/recipePictures";
import { readableRow } from "../lib/recipes/recipeRows";
import { createRecipe, deleteRecipe, findCreatedRecipe, setRecipeLabels, updateRecipe } from "../lib/recipes/recipes";
import { getRecipe } from "../lib/recipes/recipeView";
import { saveRecipe, unsaveRecipe } from "../lib/recipes/saved";

export function getRecipes(ctx: AppContext) {
  // Open to visitors, but only for scope=public: the rest of the permission checks live in listRecipes
  return (c: Context) => {
    const query = recipeListQuerySchema.parse(c.req.query());
    return c.json(query.scope === "all" ? listLibrary(ctx, viewerOf(c), query) : listRecipes(ctx, viewerOf(c), query));
  };
}

/**
 * The home list in one response: own, household and saved recipes plus the stubs of gone saved ones. Large, and loaded
 * again at every start, so it is compressed and not sent at all while nothing changed.
 */
export function getLibrary(ctx: AppContext) {
  return (c: Context) => sendRevalidatedJson(c, wholeLibrary(ctx, currentUser(c)));
}

/** Open to visitors: whether they may read the recipe is up to the permission module */
export function getOneRecipe(ctx: AppContext) {
  return (c: Context) => c.json(getRecipe(ctx, viewerOf(c), pathParam(c, "id")));
}

export function postRecipe(ctx: AppContext) {
  return async (c: Context) => {
    const body = await parseJsonBody(c);
    const viewer = currentUser(c);
    const input = recipeInputSchema.parse(body);
    const { createId } = recipeCreateSchema.parse(body);
    // No await from here on, so of two tries at the same time the second finds the recipe of the first
    const existing = createId && findCreatedRecipe(ctx, viewer, createId);
    return existing ? c.json(existing) : c.json(createRecipe(ctx, viewer, input, createId), 201);
  };
}

/** Reads a recipe from a web page and returns it for the editor; nothing is saved */
export function postImportUrl(ctx: AppContext) {
  const importer = createRecipeImporter(ctx);
  return async (c: Context) => {
    const { url } = importUrlInputSchema.parse(await parseJsonBody(c));
    const { recipe, picture } = await importer.import(url);
    return c.json({ recipe, cover: picture ? { contentType: picture.contentType, data: Buffer.from(picture.bytes).toString("base64") } : null });
  };
}

export function putRecipe(ctx: AppContext) {
  return async (c: Context) => {
    const body = await parseJsonBody(c);
    const viewer = currentUser(c);
    const input = recipeInputSchema.parse(keepStepIds(body, readableRow(ctx, viewer, pathParam(c, "id"))));
    return c.json(await updateRecipe(ctx, viewer, pathParam(c, "id"), input, recipeBaseSchema.parse(body).baseUpdatedAt));
  };
}

export function putLabels(ctx: AppContext) {
  return async (c: Context) => c.json(setRecipeLabels(ctx, currentUser(c), pathParam(c, "id"), recipeLabelsSchema.parse(await parseJsonBody(c)).labelIds));
}

export function putSave(ctx: AppContext) {
  return (c: Context) => {
    saveRecipe(ctx, currentUser(c), pathParam(c, "id"));
    return c.json(getRecipe(ctx, viewerOf(c), pathParam(c, "id")));
  };
}

export function deleteSave(ctx: AppContext) {
  return (c: Context) => {
    unsaveRecipe(ctx, currentUser(c), pathParam(c, "id"));
    return c.body(null, 204);
  };
}

export function postCopy(ctx: AppContext) {
  return async (c: Context) => c.json(await copyRecipe(ctx, currentUser(c), pathParam(c, "id")), 201);
}

export function getCooked(ctx: AppContext) {
  return (c: Context) => c.json({ items: listCooked(ctx, currentUser(c), pathParam(c, "id")) });
}

export function postCooked(ctx: AppContext) {
  return async (c: Context) => c.json(logCooked(ctx, currentUser(c), pathParam(c, "id"), cookedInputSchema.parse((await parseJsonBody(c)) ?? {}).cookedAt), 201);
}

export function removeCooked(ctx: AppContext) {
  return (c: Context) => {
    deleteCooked(ctx, currentUser(c), pathParam(c, "id"), pathParam(c, "eventId"));
    return c.body(null, 204);
  };
}

export function removeRecipe(ctx: AppContext) {
  return async (c: Context) => {
    await deleteRecipe(ctx, currentUser(c), pathParam(c, "id"));
    return c.body(null, 204);
  };
}

// The image routes answer with the updated recipe, which carries the new image version
export function putCover(ctx: AppContext) {
  return async (c: Context) => {
    await setCover(ctx, currentUser(c), pathParam(c, "id"), await readUpload(c.req.raw, ctx.config.storage.max_upload_mb));
    return c.json(getRecipe(ctx, viewerOf(c), pathParam(c, "id")));
  };
}

export function putCoverPosition(ctx: AppContext) {
  return async (c: Context) => {
    setCoverPosition(ctx, currentUser(c), pathParam(c, "id"), picturePositionSchema.parse(await parseJsonBody(c)));
    return c.json(getRecipe(ctx, viewerOf(c), pathParam(c, "id")));
  };
}

export function deleteCover(ctx: AppContext) {
  return async (c: Context) => {
    await removeCover(ctx, currentUser(c), pathParam(c, "id"));
    return c.json(getRecipe(ctx, viewerOf(c), pathParam(c, "id")));
  };
}

export function putStepPicture(ctx: AppContext) {
  return async (c: Context) => {
    await setStepPicture(ctx, currentUser(c), pathParam(c, "id"), pathParam(c, "stepId"), await readUpload(c.req.raw, ctx.config.storage.max_upload_mb));
    return c.json(getRecipe(ctx, viewerOf(c), pathParam(c, "id")));
  };
}

export function deleteStepPicture(ctx: AppContext) {
  return async (c: Context) => {
    await removeStepPicture(ctx, currentUser(c), pathParam(c, "id"), pathParam(c, "stepId"));
    return c.json(getRecipe(ctx, viewerOf(c), pathParam(c, "id")));
  };
}

export function putRating(ctx: AppContext) {
  return async (c: Context) => {
    rateRecipe(ctx, currentUser(c), pathParam(c, "id"), ratingInputSchema.parse(await parseJsonBody(c)).stars);
    return c.json(getRecipe(ctx, viewerOf(c), pathParam(c, "id")));
  };
}

export function deleteRating(ctx: AppContext) {
  return (c: Context) => {
    unrateRecipe(ctx, currentUser(c), pathParam(c, "id"));
    return c.json(getRecipe(ctx, viewerOf(c), pathParam(c, "id")));
  };
}
