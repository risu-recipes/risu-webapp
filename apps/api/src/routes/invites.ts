import type { AppContext } from "../context";
import type { AppEnv } from "../lib/auth/types";
import { Hono } from "hono";
import { checkInvite } from "../controllers/invitesController";
import { limitRequests } from "../lib/http/rateLimit";
import { rateLimits } from "../lib/http/rateLimits";

export function inviteRoutes(ctx: AppContext) {
  return new Hono<AppEnv>().get("/:token", limitRequests(ctx, "invite-check", rateLimits.inviteCheck), checkInvite(ctx));
}
