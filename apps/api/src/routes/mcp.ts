import type { AppContext } from "../context";
import type { AppEnv } from "../lib/auth/types";
import { Hono } from "hono";
import { methodNotAllowed, postMcp } from "../controllers/mcpController";

export function mcpRoutes(ctx: AppContext) {
  return new Hono<AppEnv>().post("/", postMcp(ctx)).all("/", methodNotAllowed);
}
