import type { AppContext } from "../context";
import type { AppEnv } from "../lib/auth/types";
import { Hono } from "hono";
import { getLabels } from "../controllers/labelsController";

/** The admin side lives in routes/admin.ts */
export function labelRoutes(ctx: AppContext) {
  return new Hono<AppEnv>().get("/", getLabels(ctx));
}
