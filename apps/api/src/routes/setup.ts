import type { AppContext } from "../context";
import type { AppEnv } from "../lib/auth/types";
import { Hono } from "hono";
import { getSetupStatus, postSetup } from "../controllers/setupController";
import { rateLimits } from "../lib/auth/rateLimits";
import { createSetup } from "../lib/auth/setup";
import { limitRequests } from "../lib/http/rateLimit";

export function setupRoutes(ctx: AppContext) {
  const setup = createSetup(ctx);
  return new Hono<AppEnv>().get("/", getSetupStatus(setup)).post("/", limitRequests(ctx, "setup", rateLimits.setup), postSetup(ctx, setup));
}
