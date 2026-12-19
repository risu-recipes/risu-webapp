import type { AppContext } from "../context";
import type { AppEnv } from "../lib/auth/types";
import { Hono } from "hono";
import { streamLive } from "../controllers/liveController";

export function liveRoutes(ctx: AppContext) {
  return new Hono<AppEnv>().get("/", streamLive(ctx));
}
