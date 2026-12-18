import type { AppContext } from "../../context";
import type { AuthSession, AuthUser } from "./types";
import { CodedHttpException } from "../http/errors";
import { hasPassword } from "./logins";
import { freshSessionMinutes } from "./selfDelete";

type Ctx = Pick<AppContext, "auth" | "db" | "config">;

/**
 * Gives an account that signs in through a provider only a password, the way to move from OIDC to a password. There
 * is no password to ask for, so like the other security steps of such accounts it needs a session younger than
 * `freshSessionMinutes` (403 `reauth_required` tells the web to sign in again first).
 */
export async function setOwnPassword(
  ctx: Ctx,
  { user, session, headers, newPassword }: { user: AuthUser; session: AuthSession; headers: Headers; newPassword: string },
  now = new Date()
): Promise<void> {
  if (!ctx.config.auth.password_login) {
    throw new CodedHttpException(409, "conflict", "Password login is turned off on this server");
  }
  if (hasPassword(ctx.db, user.id)) {
    throw new CodedHttpException(409, "conflict", "This account has a password already; change it instead");
  }
  if (now.getTime() - session.createdAt.getTime() > freshSessionMinutes * 60 * 1000) {
    throw new CodedHttpException(403, "reauth_required", "Sign in again to set a password");
  }
  await ctx.auth.api.setPassword({ body: { newPassword }, headers });
}
