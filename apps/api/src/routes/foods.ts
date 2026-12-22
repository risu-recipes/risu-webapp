import type { AppContext } from "../context";
import type { AppEnv } from "../lib/auth/types";
import { Hono } from "hono";
import { getFoodNames } from "../controllers/foodsController";
import { requireUser } from "../lib/auth/permissions";

/** The admin side lives in routes/admin.ts */
export function foodRoutes(ctx: AppContext) {
  return new Hono<AppEnv>().use(requireUser).get("/", getFoodNames(ctx));
}
