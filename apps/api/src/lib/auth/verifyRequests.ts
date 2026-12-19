import type { createAuthMiddleware } from "better-auth/api";
import type { Db } from "../../db/connection";
import { APIError } from "better-auth/api";
import { consumeRateLimit } from "../http/rateLimit";
import { rateLimits } from "./rateLimits";

type HookContext = Parameters<Parameters<typeof createAuthMiddleware>[0]>[0];

/**
 * Before hook of "send the verification link again": at most `rateLimits.verifyMail` per address. Counted for every
 * address, with an account or not, so the 429 tells nothing about who has one.
 */
export function refuseTooManyVerifyMails(db: Db, enabled: boolean, ctx: HookContext): void {
  if (!enabled || ctx.path !== "/send-verification-email" || typeof ctx.body?.email !== "string") {
    return;
  }
  const result = consumeRateLimit(db, `risu:verify-mail:${ctx.body.email.trim().toLowerCase()}`, rateLimits.verifyMail);
  if (!result.allowed) {
    const { retryAfter } = result;
    throw new APIError("TOO_MANY_REQUESTS", { message: "Too many verification mails for this address. Try again later.", code: "VERIFY_MAIL_LIMIT", retryAfter }, { "Retry-After": String(retryAfter) });
  }
}
