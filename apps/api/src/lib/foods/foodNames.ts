import type { FoodNamesList } from "@risu/shared/foods/foodApi";
import type { DbCtx } from "../../context";
import type { Db } from "../../db/connection";
import type { CompressedJson } from "../http/compression";
import { compressJson } from "../http/compression";
import { getCatalog } from "./catalog";
import { foodUsage } from "./recipeFoods";

/** The ETag of `GET /api/v1/foods`, which changes with the list and with how often foods are used */
export function foodNamesListEtag(ctx: DbCtx): string {
  return `"${foodUsage(ctx).version}"`;
}

/** `GET /api/v1/foods`: every food that can be linked, with how many recipes use it */
export function foodNamesList(ctx: DbCtx): FoodNamesList {
  const catalog = getCatalog(ctx);
  const { uses } = foodUsage(ctx);
  return {
    foods: catalog.foods.map((food) => ({ id: food.id, names: food.names, parent: catalog.parentOf(food.id), image: food.image, aisle: food.aisle, uses: uses.get(food.id) ?? 0 })),
    ambiguous: catalog.builtIn.ambiguous,
    hints: catalog.builtIn.hints,
  };
}

/** The last list sent per database, as bytes: built and compressed once for each ETag, not on every request */
const encodedLists = new WeakMap<Db, { etag: string; body: CompressedJson }>();

/** The food names list encoded for sending (plain and gzip), with its ETag */
export function encodedFoodNamesList(ctx: DbCtx): { body: CompressedJson; etag: string } {
  const etag = foodNamesListEtag(ctx);
  const cached = encodedLists.get(ctx.db);
  if (cached?.etag === etag) return cached;
  const encoded = { etag, body: compressJson(foodNamesList(ctx)) };
  encodedLists.set(ctx.db, encoded);
  return encoded;
}
