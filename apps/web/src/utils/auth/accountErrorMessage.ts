import { isApiRequestError } from "../../api/client";
import { i18n } from "../../i18n/i18n";
import { authErrorMessage } from "../../pages/login/authErrorMessage";

/** Codes of the account and admin screens with a message of their own, by message key. */
const MESSAGE_KEYS = {
  INVALID_PASSWORD: "auth:errors.wrongPassword",
  WRONG_PASSWORD: "auth:errors.wrongPassword",
  wrong_password: "auth:errors.wrongPassword",
  last_admin: "settings:errors.lastAdmin",
  not_found: "settings:errors.notFound",
  conflict: "settings:errors.conflict",
  email_not_configured: "settings:errors.emailNotConfigured",
  email_failed: "settings:errors.emailFailed",
  unsupported_image: "settings:errors.unsupportedImage",
  image_too_large: "settings:errors.imageTooLarge",
  own_account: "settings:errors.ownAccount",
  forbidden: "settings:errors.forbidden",
} as const;

const isKnownCode = (code: string): code is keyof typeof MESSAGE_KEYS => Object.hasOwn(MESSAGE_KEYS, code);

/** A message in the app language for a failed account or admin action; other errors go through the auth messages. */
export function accountErrorMessage(error: unknown, fallback: string): string {
  if (isApiRequestError(error) && error.code && isKnownCode(error.code)) return i18n.t(MESSAGE_KEYS[error.code]);
  return authErrorMessage(error, fallback);
}

export type DeleteFailure = "wrongPassword" | "reauth" | "lastAdmin" | "other";

/** What went wrong deleting the own account, for the screen to react to */
export function deleteFailure(error: unknown): DeleteFailure {
  if (!isApiRequestError(error)) return "other";
  if (error.code === "wrong_password") return "wrongPassword";
  if (error.code === "reauth_required") return "reauth";
  if (error.code === "last_admin") return "lastAdmin";
  return "other";
}
