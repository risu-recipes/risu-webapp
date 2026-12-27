import type { Db } from "../../db/connection";
import type { HookContext } from "./types";
import { APIError, isAPIError } from "better-auth/api";
import { eq } from "drizzle-orm";
import { user } from "../../db/schema";

/** Adds reason and end date only after a correct password, so guessers learn nothing */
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
