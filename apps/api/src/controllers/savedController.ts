import type { Context } from "hono";
import type { AppContext } from "../context";
import { currentUser } from "../lib/auth/permissions";
import { pathParam } from "../lib/http/pathParam";
import { listSaved, requestPublic } from "../lib/recipes/saved";

export function getSaved(ctx: AppContext) {
  return (c: Context) => c.json({ items: listSaved(ctx, currentUser(c).id) });
}

export function postRequestPublic(ctx: AppContext) {
  return (c: Context) => c.json(requestPublic(ctx, currentUser(c), pathParam(c, "id")), 201);
}
