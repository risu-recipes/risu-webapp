import type { PublicUser } from "@risu/shared/user";
import { ApiRequestError, isApiRequestError } from "@/api/client";

export function isBannedError(error: unknown): boolean {
  return isApiRequestError(error) && error.code === "BANNED_USER";
}

export function isLinkExpiredError(error: unknown): boolean {
  return isApiRequestError(error) && error.code === "INVALID_TOKEN";
}

/** Without this check a failed session read (blocked cookies, server error) leaves the form pending */
export function assertSignedIn(user: PublicUser | null): asserts user is PublicUser {
  if (!user) throw new ApiRequestError(0, "SESSION_MISSING", "The session could not be read after signing in");
}
