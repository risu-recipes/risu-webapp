import type { Context } from "hono";
import type { AppContext } from "../context";
import { cookedElsewhereInputSchema, cookingHistoryQuerySchema } from "@risu/shared/recipe";
import { currentUser } from "../lib/auth/permissions";
import { parseJsonBody } from "../lib/http/parseBody";
import { pathParam } from "../lib/http/pathParam";
import { deleteCookedElsewhere, logCookedElsewhere } from "../lib/recipes/cookedElsewhere";
import { listCookingHistory } from "../lib/recipes/cookingHistory";

export function getCookingHistory(ctx: AppContext) {
  return (c: Context) => c.json(listCookingHistory(ctx, currentUser(c), cookingHistoryQuerySchema.parse({ from: c.req.query("from"), to: c.req.query("to"), scope: c.req.query("scope") })));
}

export function postCookedElsewhere(ctx: AppContext) {
  return async (c: Context) => c.json(logCookedElsewhere(ctx, currentUser(c), cookedElsewhereInputSchema.parse(await parseJsonBody(c))), 201);
}

export function removeCookedElsewhere(ctx: AppContext) {
  return (c: Context) => {
    deleteCookedElsewhere(ctx, currentUser(c), pathParam(c, "id"));
    return c.body(null, 204);
  };
}
