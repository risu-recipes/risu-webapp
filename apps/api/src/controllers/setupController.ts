import type { Context } from "hono";
import type { AppContext } from "../context";
import type { createSetup } from "../lib/auth/setup";
import { maxDisplayNameLength } from "@risu/shared/user";
import { usernameSchema } from "@risu/shared/username";
import { z } from "zod";
import { isReservedEmail } from "../lib/auth/deletedUser";
import { toPublicUser } from "../lib/auth/publicUser";

const setupBody = z.strictObject({
  email: z.email().max(254).refine((email) => !isReservedEmail(email), "This email address cannot be used"),
  password: z.string().min(8).max(128),
  displayName: z.string().trim().min(1).max(maxDisplayNameLength).optional(),
  // Made from the name when left out
  username: usernameSchema.optional(),
});

type Setup = ReturnType<typeof createSetup>;

export function getSetupStatus(setup: Setup) {
  return (c: Context) => c.json({ needsSetup: setup.needsSetup() });
}

export function postSetup(ctx: AppContext, setup: Setup) {
  return async (c: Context) => {
    const body = setupBody.parse(await c.req.json().catch(() => null));
    const { user, headers } = await setup.createFirstAdmin(body);
    ctx.log.info("startup", "Set up the instance with the first admin account", { userId: user.id, username: user.username });
    // The new account is signed in right away
    for (const cookie of headers.getSetCookie()) {
      c.header("Set-Cookie", cookie, { append: true });
    }
    return c.json({ user: toPublicUser(user) }, 201);
  };
}
