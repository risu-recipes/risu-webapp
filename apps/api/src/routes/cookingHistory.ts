import type { AppContext } from "../context";
import type { AppEnv } from "../lib/auth/types";
import { Hono } from "hono";
import { getCookingHistory } from "../controllers/cookingHistoryController";
import { requireUser } from "../lib/auth/permissions";

export function cookingHistoryRoutes(ctx: AppContext) {
  return new Hono<AppEnv>().use(requireUser).get("/", getCookingHistory(ctx));
}
