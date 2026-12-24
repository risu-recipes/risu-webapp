import type { Db } from "../../db/connection";
import type { HookContext } from "./types";
import { APIError, isAPIError } from "better-auth/api";
import { eq } from "drizzle-orm";
import { user } from "../../db/schema";

/**
 * After hook of the password sign-in: Better Auth refuses a banned account with a fixed message, and only once the
 * password was right (its ban check runs when the session is made). This adds the reason and the end date the admin
 * set, so the person learns them and someone guessing passwords learns nothing.
 */
export function explainBan(db: Db, ctx: HookContext): void {
  const returned = ctx.context.returned;
  if (ctx.path !== "/sign-in/email" || !isAPIError(returned) || returned.body?.code !== "BANNED_USER" || typeof ctx.body?.email !== "string") {
    return;
  }
  const banned = db.select({ banReason: user.banReason, banExpires: user.banExpires }).from(user).where(eq(user.email, ctx.body.email.toLowerCase())).get();
  throw new APIError("FORBIDDEN", {
    message: "This account is suspended",
    code: "BANNED_USER",
    banReason: banned?.banReason || null,
    banExpires: banned?.banExpires?.toISOString() ?? null,
  });
}
