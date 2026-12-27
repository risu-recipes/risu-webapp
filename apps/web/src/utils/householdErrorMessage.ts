import { apiErrorMessage } from "./apiErrorMessage";

const HOUSEHOLD_KEYS = {
  not_found: "household:errors.notFound",
  forbidden: "household:errors.notManager",
  conflict: "household:errors.alreadyMember",
  email_not_configured: "household:errors.emailInvitesNeedMail",
} as const;

export function householdErrorMessage(error: unknown, fallback: string): string {
  return apiErrorMessage(error, fallback, HOUSEHOLD_KEYS);
}
