import type { AppContext } from "../context";
import { Hono } from "hono";
import { getInstance } from "../controllers/instanceController";

export function instanceRoutes(ctx: AppContext) {
  return new Hono().get("/", getInstance(ctx));
}
