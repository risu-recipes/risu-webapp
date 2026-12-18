import type { AppContext } from "../context";
import { Hono } from "hono";
import { streamLive } from "../controllers/liveController";

export function liveRoutes(ctx: AppContext) {
  return new Hono().get("/", streamLive(ctx));
}
