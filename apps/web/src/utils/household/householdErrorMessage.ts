import { isApiRequestError } from "../../api/client";
import { i18n } from "../../i18n/i18n";
import { accountErrorMessage } from "../auth/accountErrorMessage";

/** Household codes with a message of their own, by message key */
const MESSAGE_KEYS = {
  already_in_household: "household:errors.alreadyInHousehold",
  manager_must_hand_over: "household:errors.managerMustHandOver",
  not_found: "household:errors.notFound",
  forbidden: "household:errors.notManager",
  conflict: "household:errors.alreadyMember",
  email_not_configured: "household:errors.emailInvitesNeedMail",
} as const;

const isKnownCode = (code: string): code is keyof typeof MESSAGE_KEYS => Object.hasOwn(MESSAGE_KEYS, code);

/** A message in the app language for a failed household action */
export function householdErrorMessage(error: unknown, fallback: string): string {
  if (isApiRequestError(error) && error.code && isKnownCode(error.code)) return i18n.t(MESSAGE_KEYS[error.code]);
  return accountErrorMessage(error, fallback);
}
