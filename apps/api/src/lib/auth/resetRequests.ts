import type { createAuthMiddleware } from "better-auth/api";
import type { Db } from "../../db/connection";
import { APIError } from "better-auth/api";
import { consumeRateLimit } from "../http/rateLimit";
import { rateLimits } from "./rateLimits";
import { isAdminResetRequest } from "./resetLinks";

type HookContext = Parameters<Parameters<typeof createAuthMiddleware>[0]>[0];

/**
 * Before hook of "forgot password": at most `rateLimits.resetMail` requests per address. Counted for every address,
 * with an account or not, so the 429 tells nothing about who has one. A link an admin asks for is not counted.
 */
export function refuseTooManyResetMails(db: Db, enabled: boolean, ctx: HookContext): void {
  if (!enabled || ctx.path !== "/request-password-reset" || isAdminResetRequest() || typeof ctx.body?.email !== "string") {
    return;
  }
  const result = consumeRateLimit(db, `risu:reset-mail:${ctx.body.email.trim().toLowerCase()}`, rateLimits.resetMail);
  if (!result.allowed) {
    const { retryAfter } = result;
    throw new APIError("TOO_MANY_REQUESTS", { message: "Too many reset mails for this address. Try again later.", code: "RESET_MAIL_LIMIT", retryAfter }, { "Retry-After": String(retryAfter) });
  }
}
