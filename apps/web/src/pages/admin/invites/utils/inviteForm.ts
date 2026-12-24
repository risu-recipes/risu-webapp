import { validateEmail } from "@/utils/validation";

export const inviteExpiryDays = [1, 7, 30] as const;
export const DEFAULT_INVITE_DAYS = 7;

/** The email is optional; when given it must be an address. Returns an error message or "". */
export function validateInviteEmail(email: string): string {
  return email.trim() ? validateEmail(email.trim()) : "";
}

/** The request body: no `email` key for an invite that is not for one address */
export function inviteBody(email: string, expiresInDays: number): { email?: string; expiresInDays: number } {
  const trimmed = email.trim();
  return trimmed ? { email: trimmed, expiresInDays } : { expiresInDays };
}
