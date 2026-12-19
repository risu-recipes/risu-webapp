import type { AppContext } from "../../context";
import type { AuthSession, AuthUser } from "./types";
import { CodedHttpException, RateLimitedException } from "../http/errors";
import { deleteAccount } from "./accounts";
import { checkCountedPassword } from "./passwordLockout";

/** An account without a password (OIDC only) may delete itself only soon after it signed in */
export const freshSessionMinutes = 10;

type Ctx = Pick<AppContext, "auth" | "db" | "config" | "images" | "live" | "mailer" | "log">;

/**
 * Deletes the signed-in user's own account after proving it is them: the current password when the account has one,
 * else a session younger than `freshSessionMinutes` (403 `reauth_required` tells the web to sign in again first).
 */
export async function deleteOwnAccount(
  ctx: Ctx,
  { user, session, password, ip }: { user: AuthUser; session: AuthSession; password?: string; ip?: string },
  now = new Date()
): Promise<void> {
  const authContext = await ctx.auth.$context;
  const accounts = await authContext.internalAdapter.findAccounts(user.id);
  const credential = accounts.find((account) => account.providerId === "credential" && account.password);
  if (credential?.password) {
    // A missing password is not a guess, so it does not count towards the lockout
    if (!password) {
      throw new CodedHttpException(403, "wrong_password", "Enter your current password");
    }
    const hash = credential.password;
    const check = await checkCountedPassword(ctx.db, ctx.log, user.email, () => authContext.password.verify({ hash, password }), ip);
    if (check.retryAfter > 0) {
      throw new RateLimitedException(check.retryAfter, "Too many wrong passwords. Try again later.");
    }
    if (!check.ok) {
      throw new CodedHttpException(403, "wrong_password", "The password is not correct");
    }
  } else if (now.getTime() - session.createdAt.getTime() > freshSessionMinutes * 60 * 1000) {
    throw new CodedHttpException(403, "reauth_required", "Sign in again to delete your account");
  }
  await deleteAccount(ctx, user.id);
}
