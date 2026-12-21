import { i18n } from "../../../i18n/i18n";

/** Codes Better Auth puts in `?error=` when linking a provider to the signed-in account fails, by message key */
const LINK_ERROR_KEYS = {
  email_does_not_match: "settings:linked.errors.emailDoesNotMatch",
  account_already_linked_to_different_user: "settings:linked.errors.linkedToOtherUser",
  unable_to_link_account: "settings:linked.errors.unableToLink",
  access_denied: "auth:oidcErrors.cancelled",
} as const;

type LinkErrorCode = keyof typeof LINK_ERROR_KEYS;

const isKnownCode = (code: string): code is LinkErrorCode => Object.hasOwn(LINK_ERROR_KEYS, code);

/** The message key for the `error` a provider link came back with; unknown codes get a general one */
export function linkErrorKey(code: string) {
  return isKnownCode(code) ? LINK_ERROR_KEYS[code] : "settings:linked.errors.failed";
}

export const linkErrorMessage = (code: string) => i18n.t(linkErrorKey(code));
