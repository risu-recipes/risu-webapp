import type { InviteCheck } from "@risu/shared/admin";
import { request } from "./client";

/** Needs no session */
export function checkInvite(token: string): Promise<InviteCheck> {
  return request(`/invites/${encodeURIComponent(token)}`);
}
