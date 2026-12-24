import type { AppContext } from "../context";
import type { AppEnv } from "../lib/auth/types";
import { Hono } from "hono";
import { getProfile, getProfileByUsername, getUsernameAvailability } from "../controllers/usersController";
import { limitRequests, limitVisitors } from "../lib/http/rateLimit";
import { rateLimits } from "../lib/http/rateLimits";

export function userRoutes(ctx: AppContext) {
  return new Hono<AppEnv>()
    .get("/username-available", limitRequests(ctx, "username-check", rateLimits.usernameCheck), getUsernameAvailability(ctx))
    .get("/by-username/:username/profile", limitVisitors(ctx), getProfileByUsername(ctx))
    .get("/:id/profile", limitVisitors(ctx), getProfile(ctx));
}
