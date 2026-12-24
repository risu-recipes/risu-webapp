import type { Context } from "hono";
import type { AppContext } from "../context";
import { profileQuerySchema } from "@risu/shared/user";
import { usernameAvailabilityQuerySchema } from "@risu/shared/username";
import { viewerOf } from "../lib/auth/permissions";
import { pathParam } from "../lib/http/pathParam";
import { getUserProfile, getUserProfileByUsername } from "../lib/users/profile";
import { usernameAvailability } from "../lib/users/usernames";

// Open to visitors; getUserProfile decides whether they may see public content
export function getProfile(ctx: AppContext) {
  return (c: Context) => c.json(getUserProfile(ctx, viewerOf(c), pathParam(c, "id"), profileQuerySchema.parse(c.req.query())));
}

export function getProfileByUsername(ctx: AppContext) {
  return (c: Context) => c.json(getUserProfileByUsername(ctx, viewerOf(c), pathParam(c, "username"), profileQuerySchema.parse(c.req.query())));
}

// Open to visitors, for the sign-up form; signed in, the own username counts as available
export function getUsernameAvailability(ctx: AppContext) {
  return (c: Context) => {
    const { username } = usernameAvailabilityQuerySchema.parse(c.req.query());
    return c.json(usernameAvailability(ctx.db, username, viewerOf(c)?.id));
  };
}
