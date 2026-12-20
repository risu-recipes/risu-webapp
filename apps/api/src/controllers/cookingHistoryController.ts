import type { Context } from "hono";
import type { AppContext } from "../context";
import { cookingHistoryQuerySchema } from "@risu/shared/recipe";
import { currentUser } from "../lib/auth/permissions";
import { listCookingHistory } from "../lib/recipes/cookingHistory";

export function getCookingHistory(ctx: AppContext) {
  return (c: Context) => c.json(listCookingHistory(ctx, currentUser(c), cookingHistoryQuerySchema.parse({ from: c.req.query("from"), to: c.req.query("to"), scope: c.req.query("scope") })));
}
