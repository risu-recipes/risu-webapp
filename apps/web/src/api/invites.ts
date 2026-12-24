import type { InviteCheck } from "@risu/shared/admin";
import { request } from "./client";

/** Whether an invite link still works; the server answers without a session */
export function checkInvite(token: string): Promise<InviteCheck> {
  return request(`/invites/${encodeURIComponent(token)}`);
}
