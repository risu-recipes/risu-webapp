import type { Context } from "hono";
import type { AppContext } from "../context";
import { cookQuerySchema } from "@risu/shared/cook";
import { staplesInputSchema } from "@risu/shared/foods/pantry";
import { currentUser } from "../lib/auth/permissions";
import { cookResults, cookSuggestions } from "../lib/cook/cookResults";
import { setStaples, staplesOf } from "../lib/foods/staples";
import { parseJsonBody } from "../lib/http/parseBody";

export function getCookResults(ctx: AppContext) {
  return (c: Context) => c.json(cookResults(ctx, currentUser(c), cookQuerySchema.parse(c.req.query())));
}

export function getCookSuggestions(ctx: AppContext) {
  return (c: Context) => c.json(cookSuggestions(ctx, currentUser(c)));
}

export function getStaples(ctx: AppContext) {
  return (c: Context) => c.json(staplesOf(ctx, currentUser(c).id));
}

export function putStaples(ctx: AppContext) {
  return async (c: Context) => c.json(setStaples(ctx, currentUser(c).id, staplesInputSchema.parse(await parseJsonBody(c)).foodIds));
}
