import type { AppContext } from "../context";
import type { AppEnv } from "../lib/auth/types";
import { Hono } from "hono";
import { getCalendar } from "../controllers/calendarController";
import { limitRequests } from "../lib/http/rateLimit";
import { rateLimits } from "../lib/http/rateLimits";

/** Unauthenticated on purpose: calendar apps cannot sign in, the secret token in the path is the credential */
export function calendarRoutes(ctx: AppContext) {
  return new Hono<AppEnv>().get("/:file", limitRequests(ctx, "calendar-feed", rateLimits.calendarFeed), getCalendar(ctx));
}
