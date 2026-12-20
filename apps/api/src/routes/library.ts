import type { AppContext } from "../context";
import type { AppEnv } from "../lib/auth/types";
import { Hono } from "hono";
import { getLibrary } from "../controllers/recipesController";
import { requireUser } from "../lib/auth/permissions";

export function libraryRoutes(ctx: AppContext) {
  return new Hono<AppEnv>().get("/", requireUser, getLibrary(ctx));
}
