import type { CreateShareLinkInput, ShareLink } from "@risu/shared/share";

/** In days; 0 lasts until revoked */
export const shareExpiryDays = [0, 1, 7, 30, 90, 365] as const;

export const DEFAULT_SHARE_DAYS = 0;

export function shareLinkBody(days: number): CreateShareLinkInput {
  return days > 0 ? { expiresInDays: days } : {};
}

export type ShareLinkTiming = { kind: "never" } | { kind: "expired" | "expires"; iso: string };

/** An expired link stays listed until revoked */
export function shareLinkTiming(link: Pick<ShareLink, "expiresAt" | "expired">): ShareLinkTiming {
  if (!link.expiresAt) return { kind: "never" };
  return { kind: link.expired ? "expired" : "expires", iso: link.expiresAt };
}
