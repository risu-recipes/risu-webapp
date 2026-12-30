import type { Context } from "hono";
import type { AppContext } from "../context";
import { dietaryNeedsSchema } from "@risu/shared/foods/dietaryNeeds";
import { currentUser } from "../lib/auth/permissions";
import { getDietaryNeeds } from "../lib/foods/dietaryNeeds";
import { parseJsonBody } from "../lib/http/parseBody";
import { setDietaryNeeds } from "../lib/me/dietaryNeeds";

export function getMyDietaryNeeds(ctx: AppContext) {
  return (c: Context) => c.json({ dietaryNeeds: getDietaryNeeds(ctx.db, currentUser(c).id) });
}

export function putMyDietaryNeeds(ctx: AppContext) {
  return async (c: Context) => c.json({ dietaryNeeds: setDietaryNeeds(ctx, currentUser(c).id, dietaryNeedsSchema.parse(await parseJsonBody(c))) });
}
