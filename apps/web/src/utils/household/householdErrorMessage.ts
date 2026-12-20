import { apiErrorMessage } from "../apiErrorMessage";

/** Codes that mean something more specific in the household screens, by message key */
const HOUSEHOLD_KEYS = {
  not_found: "household:errors.notFound",
  forbidden: "household:errors.notManager",
  conflict: "household:errors.alreadyMember",
  email_not_configured: "household:errors.emailInvitesNeedMail",
} as const;

/** A message in the app language for a failed household action */
export function householdErrorMessage(error: unknown, fallback: string): string {
  return apiErrorMessage(error, fallback, HOUSEHOLD_KEYS);
}
