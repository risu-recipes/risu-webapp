import type { AppContext } from "../context";
import type { AppEnv } from "../lib/auth/types";
import { Hono } from "hono";
import { getDiscover } from "../controllers/discoverController";

export function discoverRoutes(ctx: AppContext) {
  return new Hono<AppEnv>().get("/", getDiscover(ctx));
}
