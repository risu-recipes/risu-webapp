import type { Db } from "../../../db/connection";
import type { HookContext } from "../types";
import type { AuthDeps } from "./authDeps";
import { APIError, createAuthMiddleware, getSessionFromCtx } from "better-auth/api";
import { eq } from "drizzle-orm";
import { user } from "../../../db/schema";
import { refuseUnvalidatedUserFields } from "../account/userFields";
import { logAuthOutcome } from "../authLog";
import { explainBan } from "../bannedNotice";
import { refuseTooManyMailRequests } from "../password/mailRequestLimits";
import { refuseLockedPassword, settlePasswordAttempt } from "../password/passwordLockout";
import { requireReauth } from "../password/reauth";
import { refuseUnlinkingLastUsable } from "./lastLogin";
import { carryInviteThroughOidc, refuseReservedEmail, refuseUninvitedSignUp, signUpPath } from "./signUpRules";

/** Ways of Better Auth that would get around ours */
function refuseUnusedRoutes(ctx: HookContext): void {
  // The bare password check is served over HTTP but counts nothing towards the lockout; nothing here uses it
  if (ctx.path === "/verify-password") {
    throw new APIError("NOT_FOUND");
  }
  // A posted ID token signs in without the callback, where the registration, invite and setup rules run
  if ((ctx.path === "/sign-in/social" || ctx.path === "/link-social") && ctx.body?.idToken) {
    throw new APIError("BAD_REQUEST", { message: "Sign in through the provider's login page", code: "ID_TOKEN_SIGN_IN_DISABLED" });
  }
}

function emailTakenByOther(db: Db, email: string, userId: string): boolean {
  const owner = db.select({ id: user.id }).from(user).where(eq(user.email, email.trim().toLowerCase())).get();
  return owner !== undefined && owner.id !== userId;
}

/**
 * Without mail Better Auth answers success for a taken address and changes nothing, so the person would think it
 * worked; with mail it sends nothing either way, and the address's owner is not told about the attempt
 */
async function refuseTakenEmail({ db, mailer }: AuthDeps, ctx: HookContext): Promise<void> {
  const userId = (await getSessionFromCtx(ctx))?.user.id;
  if (!mailer.enabled && userId && typeof ctx.body?.newEmail === "string" && emailTakenByOther(db, ctx.body.newEmail, userId)) {
    throw new APIError("UNPROCESSABLE_ENTITY", { message: "This email address cannot be used", code: "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL" });
  }
}

/** Runs before every request Better Auth answers: first the rules for all of them, then those of one route */
export function beforeRequest(deps: AuthDeps) {
  const { config, db, log } = deps;
  return createAuthMiddleware(async (ctx) => {
    refuseUnusedRoutes(ctx);
    refuseUnvalidatedUserFields(ctx.path, ctx.body);
    await refuseLockedPassword(db, log, ctx);
    refuseTooManyMailRequests(db, config.auth.rate_limit.enabled, ctx);
    switch (ctx.path) {
      case "/sign-in/social":
        await carryInviteThroughOidc(ctx);
        break;
      case "/change-email":
        refuseReservedEmail(ctx.body?.newEmail);
        await requireReauth(db, log, ctx);
        await refuseTakenEmail(deps, ctx);
        break;
      case "/unlink-account":
        await requireReauth(db, log, ctx);
        await refuseUnlinkingLastUsable(deps, ctx);
        break;
      case signUpPath:
        refuseUninvitedSignUp(deps, ctx);
        break;
    }
  });
}

const logOutEverywherePaths = new Set(["/revoke-other-sessions", "/revoke-sessions"]);

/** Runs after every request, whether it worked or was refused */
export function afterRequest({ db, log, hooks }: AuthDeps) {
  return createAuthMiddleware(async (ctx) => {
    await settlePasswordAttempt(db, log, ctx);
    // Before explainBan, which throws its own refusal
    await logAuthOutcome(log, db, ctx);
    explainBan(db, ctx);
    const session = ctx.context.session;
    if (!session || ctx.context.returned instanceof APIError) {
      return;
    }
    // Logging out everywhere also takes the API keys, so a leaked key goes with a leaked session
    if (logOutEverywherePaths.has(ctx.path)) {
      hooks.loggedOutEverywhere?.(session.user.id);
    }
    if (ctx.path === "/change-password") {
      hooks.passwordChanged?.(session.user.id);
    }
  });
}
