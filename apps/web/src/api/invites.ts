import { request } from "./client";

export interface InviteCheck {
  valid: boolean;
  /** The address the invite was made for; the account must use it */
  email: string | null;
  /** Who made the invite, as others see them; null when they are gone */
  invitedBy: string | null;
}

/** Whether an invite link still works; the server answers without a session */
export function checkInvite(token: string): Promise<InviteCheck> {
  return request(`/invites/${encodeURIComponent(token)}`);
}
