import type { AppContext } from "../../../context";
import type { AuthSession, AuthUser } from "../types";
import { CodedHttpException } from "../../http/errors";
import { hasPassword } from "../account/logins";
import { isFreshSession } from "./reauth";

/** For moving from OIDC to a password; needs a recent sign-in (403 `reauth_required`) */
export async function setOwnPassword(
  ctx: AppContext,
  { user, session, headers, newPassword }: { user: AuthUser; session: AuthSession; headers: Headers; newPassword: string },
  now = new Date()
): Promise<void> {
  if (!ctx.config.auth.password_login) {
    throw new CodedHttpException(409, "conflict", "Password login is turned off on this server");
  }
  if (hasPassword(ctx.db, user.id)) {
    throw new CodedHttpException(409, "conflict", "This account has a password already; change it instead");
  }
  if (!isFreshSession(session, now)) {
    throw new CodedHttpException(403, "reauth_required", "Sign in again to set a password");
  }
  await ctx.auth.api.setPassword({ body: { newPassword }, headers });
}
