import type { PublicUser } from "@risu/shared/user";
import { ApiRequestError, isApiRequestError } from "../../api/client";
import { i18n } from "../../i18n/i18n";
import { errorMessage } from "../../utils/errorMessage";
import { retryWhen } from "../../utils/retryWait/retryWait";

/** Error codes (ours and Better Auth's) with a message of their own, by message key. */
const MESSAGE_KEYS = {
  INVALID_EMAIL_OR_PASSWORD: "auth:errors.invalidCredential",
  INVALID_PASSWORD: "auth:errors.invalidCredential",
  wrong_password: "auth:errors.invalidCredential",
  WRONG_PASSWORD: "auth:errors.wrongPassword",
  INVALID_EMAIL: "common:validation.emailInvalid",
  USER_ALREADY_EXISTS: "auth:errors.emailInUse",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "auth:errors.emailInUse",
  PASSWORD_TOO_SHORT: "auth:errors.weakPassword",
  PASSWORD_TOO_LONG: "auth:errors.weakPassword",
  INVITE_REQUIRED: "auth:errors.registrationRestricted",
  INVALID_CODE: "auth:errors.invalidCode",
  INVALID_BACKUP_CODE: "auth:errors.invalidCode",
  TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE: "auth:errors.tooManyRequests",
  rate_limited: "auth:errors.tooManyRequests",
  PASSWORD_LOCKED: "auth:errors.passwordLocked",
  RESET_MAIL_LIMIT: "auth:errors.resetMailLimit",
  VERIFY_MAIL_LIMIT: "auth:errors.verifyMailLimit",
  network: "auth:errors.network",
  SESSION_NOT_FRESH: "auth:errors.requiresRecentLogin",
  reauth_required: "auth:errors.requiresRecentLogin",
  REAUTH_REQUIRED: "auth:errors.requiresRecentLogin",
  BANNED_USER: "auth:errors.userDisabled",
  INVALID_TOKEN: "auth:errors.linkExpired",
  INVALID_TWO_FACTOR_COOKIE: "auth:errors.twoFactorExpired",
  SESSION_MISSING: "auth:errors.sessionMissing",
  USERNAME_INVALID: "common:username.errors.invalid",
  USERNAME_RESERVED: "common:username.errors.reserved",
  USERNAME_TAKEN: "common:username.errors.taken",
  username_taken: "common:username.errors.taken",
} as const;

const isKnownCode = (code: string): code is keyof typeof MESSAGE_KEYS =>
  Object.hasOwn(MESSAGE_KEYS, code);

/**
 * A message in the app language for a failed auth action. Server errors are
 * told by their code (their own message is English and technical); the closed
 * registration has no code, only the status. A code without a message gets
 * `fallback`. Other errors keep their message.
 */
export function authErrorMessage(error: unknown, fallback: string): string {
  if (!isApiRequestError(error)) return errorMessage(error, fallback);
  // Only the wait messages have {{when}}; i18next ignores it for the others
  const options = { when: retryWhen(error) };
  if (error.code && isKnownCode(error.code)) return i18n.t(MESSAGE_KEYS[error.code], options);
  if (error.status === 429) return i18n.t("auth:errors.tooManyRequests", options);
  return fallback;
}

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
