import type { AppContext } from "../../context";
import type { AuthSession, AuthUser } from "./types";
import { CodedHttpException } from "../http/errors";
import { deleteAccount } from "./accounts";

/** An account without a password (OIDC only) may delete itself only soon after it signed in */
export const freshSessionMinutes = 10;

type Ctx = Pick<AppContext, "auth" | "db" | "config" | "images" | "live" | "mailer" | "log">;

/**
 * Deletes the signed-in user's own account after proving it is them: the current password when the account has one,
 * else a session younger than `freshSessionMinutes` (403 `reauth_required` tells the web to sign in again first).
 */
export async function deleteOwnAccount(
  ctx: Ctx,
  { user, session, password }: { user: AuthUser; session: AuthSession; password?: string },
  now = new Date()
): Promise<void> {
  const authContext = await ctx.auth.$context;
  const accounts = await authContext.internalAdapter.findAccounts(user.id);
  const credential = accounts.find((account) => account.providerId === "credential" && account.password);
  if (credential?.password) {
    const matches = password ? await authContext.password.verify({ hash: credential.password, password }) : false;
    if (!matches) {
      throw new CodedHttpException(403, "wrong_password", "The password is not correct");
    }
  } else if (now.getTime() - session.createdAt.getTime() > freshSessionMinutes * 60 * 1000) {
    throw new CodedHttpException(403, "reauth_required", "Sign in again to delete your account");
  }
  await deleteAccount(ctx, user.id);
}
