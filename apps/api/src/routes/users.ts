import type { AppContext } from "../context";
import type { AppEnv } from "../lib/auth/types";
import { Hono } from "hono";
import { getProfile, getProfileByUsername, getUsernameAvailability } from "../controllers/usersController";
import { rateLimits } from "../lib/auth/rateLimits";
import { limitRequests } from "../lib/http/rateLimit";

export function userRoutes(ctx: AppContext) {
  return new Hono<AppEnv>()
    .get("/username-available", limitRequests(ctx, "username-check", rateLimits.usernameCheck), getUsernameAvailability(ctx))
    .get("/by-username/:username/profile", getProfileByUsername(ctx))
    .get("/:id/profile", getProfile(ctx));
}
