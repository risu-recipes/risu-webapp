import { isApiRequestError } from "../../api/client";
import { i18n } from "../../i18n/i18n";
import { authErrorMessage } from "../../pages/login/authErrorMessage";
import { isReauthError } from "./reauth";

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
  registration_closed: "settings:errors.registrationClosed",
  LAST_LOGIN_METHOD: "settings:linked.lastWay",
} as const;

const isKnownCode = (code: string): code is keyof typeof MESSAGE_KEYS => Object.hasOwn(MESSAGE_KEYS, code);

/** A message in the app language for a failed account or admin action; other errors go through the auth messages. */
export function accountErrorMessage(error: unknown, fallback: string): string {
  if (isApiRequestError(error) && error.code && isKnownCode(error.code)) return i18n.t(MESSAGE_KEYS[error.code]);
  return authErrorMessage(error, fallback);
}

/** What went wrong deleting the own account that the dialog shows itself; anything else is a toast */
export type DeleteFailure = "wrongPassword" | "reauth";

/** The failure the delete dialog reacts to, or null for one it only tells in a toast */
export function deleteFailure(error: unknown): DeleteFailure | null {
  if (isReauthError(error)) return "reauth";
  if (isApiRequestError(error) && error.code === "wrong_password") return "wrongPassword";
  return null;
}
