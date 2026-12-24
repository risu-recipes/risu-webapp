import type { AppContext } from "../context";
import type { AppEnv } from "../lib/auth/types";
import { Hono } from "hono";
import { getSetupStatus, postSetup } from "../controllers/setupController";
import { createSetup } from "../lib/auth/setup/setup";
import { limitRequests } from "../lib/http/rateLimit";
import { rateLimits } from "../lib/http/rateLimits";

export function setupRoutes(ctx: AppContext) {
  const setup = createSetup(ctx);
  return new Hono<AppEnv>().get("/", getSetupStatus(setup)).post("/", limitRequests(ctx, "setup", rateLimits.setup), postSetup(ctx, setup));
}
