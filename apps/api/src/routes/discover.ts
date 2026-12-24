import type { AppContext } from "../context";
import type { AppEnv } from "../lib/auth/types";
import { Hono } from "hono";
import { getDiscover } from "../controllers/discoverController";
import { limitVisitors } from "../lib/http/rateLimit";

export function discoverRoutes(ctx: AppContext) {
  return new Hono<AppEnv>().get("/", limitVisitors(ctx), getDiscover(ctx));
}
