import type { AdminInvite } from "@risu/shared/admin";

/** Which date tells most about an invite: when it was used or revoked, else when it expires */
export function inviteDate(invite: Pick<AdminInvite, "status" | "expiresAt" | "usedAt" | "revokedAt">): {
  kind: "expiresOn" | "usedOn" | "revokedOn";
  iso: string;
} {
  if (invite.status === "used" && invite.usedAt) return { kind: "usedOn", iso: invite.usedAt };
  if (invite.status === "revoked" && invite.revokedAt) return { kind: "revokedOn", iso: invite.revokedAt };
  return { kind: "expiresOn", iso: invite.expiresAt };
}
