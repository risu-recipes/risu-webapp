import type { PublicUser } from "@risu/shared/user";
import { ApiRequestError, isApiRequestError } from "../../api/client";

/** The server refuses to sign in a banned account */
export function isBannedError(error: unknown): boolean {
  return isApiRequestError(error) && error.code === "BANNED_USER";
}

/** A reset link (or its token) the server no longer accepts */
export function isLinkExpiredError(error: unknown): boolean {
  return isApiRequestError(error) && error.code === "INVALID_TOKEN";
}

/**
 * After a sign-in the session must be readable; without this check a failed read would leave the form
 * pending forever (blocked cookies, a server error).
 */
export function assertSignedIn(user: PublicUser | null): asserts user is PublicUser {
  if (!user) throw new ApiRequestError(0, "SESSION_MISSING", "The session could not be read after signing in");
}
