import type { AppContext } from "../context";
import type { AppEnv } from "../lib/auth/types";
import { Hono } from "hono";
import { getSaved, postRequestPublic } from "../controllers/savedController";
import { requireUser } from "../lib/auth/permissions";

export function savedRoutes(ctx: AppContext) {
  return new Hono<AppEnv>()
    .use(requireUser)
    .get("/", getSaved(ctx))
    .post("/:id/request-public", postRequestPublic(ctx));
}
