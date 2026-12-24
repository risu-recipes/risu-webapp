import type { UnmatchedFoodNameCount, UnmatchedFoodNames } from "@risu/shared/foods/foodApi";
import type { Context } from "hono";
import type { AppContext } from "../context";
import { adminFoodListQuerySchema, foodInputSchema, foodSpellingInputSchema, ignoredNameSchema, usdaSearchQuerySchema } from "@risu/shared/foods/foodApi";
import { currentUser } from "../lib/auth/permissions";
import { addFoodSpelling, createFood, deleteFood, getAdminFood, listAdminFoods, resetFood, restoreFood, updateFood } from "../lib/foods/adminFoods";
import { encodedFoodNamesList, foodNamesListEtag } from "../lib/foods/foodNames";
import { ignoreFoodName, unignoreFoodName, unmatchedFoodNameCount, unmatchedFoodNames } from "../lib/foods/unmatched";
import { searchUsda } from "../lib/foods/usda";
import { negotiateJson } from "../lib/http/compression";
import { etagMatches } from "../lib/http/etag";
import { parseJsonBody } from "../lib/http/parseBody";
import { pathParam } from "../lib/http/pathParam";

/**
 * The editor loads it once when it opens; the ETag spares the download while nothing changed, and gzip (about a
 * sixth of the size) when it did. The bytes are compressed once per ETag.
 */
export function getFoodNames(ctx: AppContext) {
  return (c: Context) => {
    currentUser(c);
    const etag = foodNamesListEtag(ctx);
    const headers = { "ETag": etag, "Cache-Control": "private, no-cache", "Vary": "Accept-Encoding" };
    if (etagMatches(c.req.header("If-None-Match"), etag)) return c.body(null, 304, headers);
    const { bytes, headers: encoding } = negotiateJson(encodedFoodNamesList(ctx).body, c.req.header("Accept-Encoding"));
    return c.body(bytes, 200, { ...headers, ...encoding });
  };
}

export function getAdminFoods(ctx: AppContext) {
  return (c: Context) => c.json(listAdminFoods(ctx, adminFoodListQuerySchema.parse(c.req.query())));
}

export function getAdminFoodById(ctx: AppContext) {
  return (c: Context) => c.json(getAdminFood(ctx, pathParam(c, "id")));
}

export function postFood(ctx: AppContext) {
  return async (c: Context) => c.json(createFood(ctx, currentUser(c).id, foodInputSchema.parse(await parseJsonBody(c))), 201);
}

export function putFood(ctx: AppContext) {
  return async (c: Context) => c.json(updateFood(ctx, currentUser(c).id, pathParam(c, "id"), foodInputSchema.parse(await parseJsonBody(c))));
}

export function postFoodSpelling(ctx: AppContext) {
  return async (c: Context) => {
    const { language, spelling } = foodSpellingInputSchema.parse(await parseJsonBody(c));
    return c.json(addFoodSpelling(ctx, currentUser(c).id, pathParam(c, "id"), language, spelling));
  };
}

export function removeFood(ctx: AppContext) {
  return (c: Context) => {
    deleteFood(ctx, currentUser(c).id, pathParam(c, "id"));
    return c.body(null, 204);
  };
}

export function postRestoreFood(ctx: AppContext) {
  return (c: Context) => c.json(restoreFood(ctx, pathParam(c, "id")));
}

export function postResetFood(ctx: AppContext) {
  return (c: Context) => c.json(resetFood(ctx, pathParam(c, "id")));
}

export function getUnmatchedFoodNames(ctx: AppContext) {
  return (c: Context) => {
    const { items, ignored } = unmatchedFoodNames(ctx);
    return c.json({ items, ignored } satisfies UnmatchedFoodNames);
  };
}

export function getUnmatchedFoodNameCount(ctx: AppContext) {
  return (c: Context) => c.json({ count: unmatchedFoodNameCount(ctx) } satisfies UnmatchedFoodNameCount);
}

export function postIgnoredFoodName(ctx: AppContext) {
  return async (c: Context) => {
    ignoreFoodName(ctx, currentUser(c).id, ignoredNameSchema.parse(await parseJsonBody(c)).name);
    return c.body(null, 204);
  };
}

export function removeIgnoredFoodName(ctx: AppContext) {
  return (c: Context) => {
    unignoreFoodName(ctx, ignoredNameSchema.parse(c.req.query()).name);
    return c.body(null, 204);
  };
}

export function getUsdaFoods() {
  return (c: Context) => c.json(searchUsda(usdaSearchQuerySchema.parse(c.req.query()).q));
}
