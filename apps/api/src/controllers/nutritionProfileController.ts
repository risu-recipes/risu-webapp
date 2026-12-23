import type { Context } from "hono";
import type { AppContext } from "../context";
import { nutritionProfileSchema } from "@risu/shared/nutrition/profile";
import { currentUser } from "../lib/auth/permissions";
import { parseJsonBody } from "../lib/http/parseBody";
import { getNutritionProfile, removeNutritionProfile, setNutritionProfile } from "../lib/me/nutritionProfile";

export function getMyNutritionProfile(ctx: AppContext) {
  return (c: Context) => c.json({ profile: getNutritionProfile(ctx, currentUser(c).id) });
}

export function putMyNutritionProfile(ctx: AppContext) {
  return async (c: Context) => c.json({ profile: setNutritionProfile(ctx, currentUser(c).id, nutritionProfileSchema.parse(await parseJsonBody(c))) });
}

export function deleteMyNutritionProfile(ctx: AppContext) {
  return (c: Context) => {
    removeNutritionProfile(ctx, currentUser(c).id);
    return c.body(null, 204);
  };
}
