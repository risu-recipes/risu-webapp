import type { AppContext } from "../../../context";
import type { ReauthFailure } from "../password/reauth";
import type { AuthSession, AuthUser } from "../types";
import { CodedHttpException, RateLimitedException } from "../../http/errors";
import { reauthFailure } from "../password/reauth";
import { deleteAccount } from "./accounts";

/** The answer to someone who could not prove that the account is theirs (403 `reauth_required` tells the web to sign in again first) */
function refusal(failure: ReauthFailure): Error {
  switch (failure.reason) {
    case "password_missing":
      return new CodedHttpException(403, "wrong_password", "Enter your current password");
    case "password_wrong":
      return new CodedHttpException(403, "wrong_password", "The password is not correct");
    case "locked":
      return new RateLimitedException(failure.retryAfter, "Too many wrong passwords. Try again later.");
    case "session_too_old":
      return new CodedHttpException(403, "reauth_required", "Sign in again to delete your account");
  }
}

/** Deletes the signed-in user's own account after proving it is them (see `reauthFailure`) */
export async function deleteOwnAccount(
  ctx: AppContext,
  { user, session, password, ip }: { user: AuthUser; session: AuthSession; password?: string; ip?: string },
  now = new Date()
): Promise<void> {
  const failure = await reauthFailure({ db: ctx.db, log: ctx.log, authContext: await ctx.auth.$context }, { user, session, password, ip }, now);
  if (failure) {
    throw refusal(failure);
  }
  await deleteAccount(ctx, user.id);
}
