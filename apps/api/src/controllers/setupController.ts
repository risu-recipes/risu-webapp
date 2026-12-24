import type { Context } from "hono";
import type { AppContext } from "../context";
import type { createSetup } from "../lib/auth/setup/setup";
import { setupSchema } from "@risu/shared/instance";
import { isReservedEmail } from "../lib/auth/account/deletedUser";
import { toPublicUser } from "../lib/auth/account/publicUser";
import { parseJsonBody } from "../lib/http/parseBody";

const setupBody = setupSchema.extend({
  email: setupSchema.shape.email.refine((email) => !isReservedEmail(email), "This email address cannot be used"),
});

type Setup = ReturnType<typeof createSetup>;

export function getSetupStatus(setup: Setup) {
  return (c: Context) => c.json({ needsSetup: setup.needsSetup() });
}

export function postSetup(ctx: AppContext, setup: Setup) {
  return async (c: Context) => {
    const body = setupBody.parse(await parseJsonBody(c));
    const { user, headers } = await setup.createFirstAdmin(body);
    ctx.log.info("startup", "Set up the instance with the first admin account", { userId: user.id, username: user.username });
    // The new account is signed in right away
    for (const cookie of headers.getSetCookie()) {
      c.header("Set-Cookie", cookie, { append: true });
    }
    return c.json({ user: toPublicUser(user) }, 201);
  };
}
