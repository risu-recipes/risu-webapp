import { signOutOfSession } from "../../api/auth";
import { isApiRequestError } from "../../api/client";
import { loginPath } from "./accessRules";

/** Codes (ours and Better Auth's) for a change that needs a recent login */
const REAUTH_CODES = new Set(["reauth_required", "REAUTH_REQUIRED", "SESSION_NOT_FRESH"]);

/** The server wants a recent login before this change */
export function isReauthError(error: unknown): boolean {
  return isApiRequestError(error) && error.code !== undefined && REAUTH_CODES.has(error.code);
}

/** A provider-only account proves itself by logging in again, which needs the old session ended first; the login returns to `returnTo` */
export async function logInAgain(returnTo: string): Promise<void> {
  await signOutOfSession();
  window.location.assign(loginPath(returnTo));
}
