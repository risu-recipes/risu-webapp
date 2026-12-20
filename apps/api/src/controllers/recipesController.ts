import type { Context } from "hono";
import type { AppContext } from "../context";
import { Buffer } from "node:buffer";
import { recipeLabelsSchema } from "@risu/shared/label";
import { cookedInputSchema, importUrlInputSchema, ratingInputSchema, recipeBaseSchema, recipeInputSchema, recipeListQuerySchema } from "@risu/shared/recipe";
import { currentUser } from "../lib/auth/permissions";
import { parseJsonBody } from "../lib/http/parseBody";
import { readUpload } from "../lib/images/readUpload";
import { deleteCooked, listCooked, logCooked } from "../lib/recipes/cooked";
import { copyRecipe } from "../lib/recipes/copy";
import { createRecipeImporter } from "../lib/recipes/import/createRecipeImporter";
import { keepStepIds } from "../lib/recipes/keepStepIds";
import { listLibrary, wholeLibrary } from "../lib/recipes/library";
import { viewerOf } from "../lib/recipes/permissions";
import { rateRecipe, unrateRecipe } from "../lib/recipes/ratings";
import { removeCover, removeStepPicture, setCover, setStepPicture } from "../lib/recipes/recipePictures";
import { readableRow } from "../lib/recipes/recipeRows";
import { createRecipe, deleteRecipe, getRecipe, listRecipes, setRecipeLabels, updateRecipe } from "../lib/recipes/recipes";
import { saveRecipe, unsaveRecipe } from "../lib/recipes/saved";

const recipeId = (c: Context) => c.req.param("id") ?? "";

export function getRecipes(ctx: AppContext) {
  // Open to visitors, but only for scope=public: the rest of the permission checks live in listRecipes
  return (c: Context) => {
    const query = recipeListQuerySchema.parse(c.req.query());
    return c.json(query.scope === "all" ? listLibrary(ctx, viewerOf(c), query) : listRecipes(ctx, viewerOf(c), query));
  };
}

/** The home list in one response: own, household and saved recipes plus the stubs of gone saved ones */
export function getLibrary(ctx: AppContext) {
  return (c: Context) => c.json(wholeLibrary(ctx, currentUser(c)));
}

/** Open to visitors: whether they may read the recipe is up to the permission module */
export function getOneRecipe(ctx: AppContext) {
  return (c: Context) => c.json(getRecipe(ctx, viewerOf(c), recipeId(c)));
}

export function postRecipe(ctx: AppContext) {
  return async (c: Context) => c.json(createRecipe(ctx, currentUser(c), recipeInputSchema.parse(await parseJsonBody(c))), 201);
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
    const input = recipeInputSchema.parse(keepStepIds(body, readableRow(ctx, viewer, recipeId(c))));
    return c.json(await updateRecipe(ctx, viewer, recipeId(c), input, recipeBaseSchema.parse(body).baseUpdatedAt));
  };
}

export function putLabels(ctx: AppContext) {
  return async (c: Context) => c.json(setRecipeLabels(ctx, currentUser(c), recipeId(c), recipeLabelsSchema.parse(await parseJsonBody(c)).labelIds));
}

export function putSave(ctx: AppContext) {
  return (c: Context) => {
    saveRecipe(ctx, currentUser(c), recipeId(c));
    return c.json(getRecipe(ctx, viewerOf(c), recipeId(c)));
  };
}

export function deleteSave(ctx: AppContext) {
  return (c: Context) => {
    unsaveRecipe(ctx, currentUser(c), recipeId(c));
    return c.body(null, 204);
  };
}

export function postCopy(ctx: AppContext) {
  return async (c: Context) => c.json(await copyRecipe(ctx, currentUser(c), recipeId(c)), 201);
}

export function getCooked(ctx: AppContext) {
  return (c: Context) => c.json({ items: listCooked(ctx, currentUser(c), recipeId(c)) });
}

export function postCooked(ctx: AppContext) {
  return async (c: Context) => c.json(logCooked(ctx, currentUser(c), recipeId(c), cookedInputSchema.parse((await parseJsonBody(c)) ?? {}).cookedAt), 201);
}

export function removeCooked(ctx: AppContext) {
  return (c: Context) => {
    deleteCooked(ctx, currentUser(c), recipeId(c), c.req.param("eventId") ?? "");
    return c.body(null, 204);
  };
}

export function removeRecipe(ctx: AppContext) {
  return async (c: Context) => {
    await deleteRecipe(ctx, currentUser(c), recipeId(c));
    return c.body(null, 204);
  };
}

// The image routes answer with the updated recipe, which carries the new image version
export function putCover(ctx: AppContext) {
  return async (c: Context) => {
    await setCover(ctx, currentUser(c), recipeId(c), await readUpload(c.req.raw, ctx.config.storage.max_upload_mb));
    return c.json(getRecipe(ctx, viewerOf(c), recipeId(c)));
  };
}

export function deleteCover(ctx: AppContext) {
  return async (c: Context) => {
    await removeCover(ctx, currentUser(c), recipeId(c));
    return c.json(getRecipe(ctx, viewerOf(c), recipeId(c)));
  };
}

export function putStepPicture(ctx: AppContext) {
  return async (c: Context) => {
    await setStepPicture(ctx, currentUser(c), recipeId(c), c.req.param("stepId") ?? "", await readUpload(c.req.raw, ctx.config.storage.max_upload_mb));
    return c.json(getRecipe(ctx, viewerOf(c), recipeId(c)));
  };
}

export function deleteStepPicture(ctx: AppContext) {
  return async (c: Context) => {
    await removeStepPicture(ctx, currentUser(c), recipeId(c), c.req.param("stepId") ?? "");
    return c.json(getRecipe(ctx, viewerOf(c), recipeId(c)));
  };
}

export function putRating(ctx: AppContext) {
  return async (c: Context) => {
    rateRecipe(ctx, currentUser(c), recipeId(c), ratingInputSchema.parse(await parseJsonBody(c)).stars);
    return c.json(getRecipe(ctx, viewerOf(c), recipeId(c)));
  };
}

export function deleteRating(ctx: AppContext) {
  return (c: Context) => {
    unrateRecipe(ctx, currentUser(c), recipeId(c));
    return c.json(getRecipe(ctx, viewerOf(c), recipeId(c)));
  };
}
