import type { AppContext } from "../context";
import type { AppEnv } from "../lib/auth/types";
import { Hono } from "hono";
import { postReport } from "../controllers/reportsController";
import { requireUser } from "../lib/auth/permissions";

export function reportRoutes(ctx: AppContext) {
  return new Hono<AppEnv>().use(requireUser).post("/", postReport(ctx));
}
