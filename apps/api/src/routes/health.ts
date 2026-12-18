import type { AppContext } from "../context";
import { Hono } from "hono";
import { getHealth } from "../controllers/healthController";

export function healthRoutes(ctx: AppContext) {
  return new Hono().get("/", getHealth(ctx));
}
