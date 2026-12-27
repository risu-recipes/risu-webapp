import type { Db } from "../../../db/connection";
import type { HookContext } from "../types";
import { APIError } from "better-auth/api";
import { consumeRateLimit } from "../../http/rateLimit";
import { rateLimits } from "../../http/rateLimits";
import { isAdminResetRequest } from "./resetLinks";

const mailRequests: Record<string, { rule: typeof rateLimits.resetMail; key: string; code: string; mails: string }> = {
  "/request-password-reset": { rule: rateLimits.resetMail, key: "reset-mail", code: "RESET_MAIL_LIMIT", mails: "reset mails" },
  "/send-verification-email": { rule: rateLimits.verifyMail, key: "verify-mail", code: "VERIFY_MAIL_LIMIT", mails: "verification mails" },
};

/** Counts every address, account or not, so a 429 reveals nothing. Admin-requested reset links are not counted */
export function refuseTooManyMailRequests(db: Db, enabled: boolean, ctx: HookContext): void {
  const request = mailRequests[ctx.path];
  if (!enabled || !request || isAdminResetRequest() || typeof ctx.body?.email !== "string") {
    return;
  }
  const result = consumeRateLimit(db, `risu:${request.key}:${ctx.body.email.trim().toLowerCase()}`, request.rule);
  if (!result.allowed) {
    const { retryAfter } = result;
    throw new APIError("TOO_MANY_REQUESTS", { message: `Too many ${request.mails} for this address. Try again later.`, code: request.code, retryAfter }, { "Retry-After": String(retryAfter) });
  }
}
