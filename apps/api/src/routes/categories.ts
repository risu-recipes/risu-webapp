import type { AppContext } from "../context";
import type { AppEnv } from "../lib/auth/types";
import { Hono } from "hono";
import { getCategories } from "../controllers/categoriesController";
import { limitVisitors } from "../lib/http/rateLimit";

/** The admin side lives in routes/admin.ts */
export function categoryRoutes(ctx: AppContext) {
  return new Hono<AppEnv>().get("/", limitVisitors(ctx), getCategories(ctx));
}
