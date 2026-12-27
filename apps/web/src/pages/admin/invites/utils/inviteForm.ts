import { validateEmail } from "@/utils/validation";

export const inviteExpiryDays = [1, 7, 30] as const;
export const DEFAULT_INVITE_DAYS = 7;

/** Returns an error message or "" */
export function validateInviteEmail(email: string): string {
  return email.trim() ? validateEmail(email.trim()) : "";
}

/** No `email` key for an invite not tied to one address */
export function inviteBody(email: string, expiresInDays: number): { email?: string; expiresInDays: number } {
  const trimmed = email.trim();
  return trimmed ? { email: trimmed, expiresInDays } : { expiresInDays };
}
