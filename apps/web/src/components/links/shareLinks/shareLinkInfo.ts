import type { CreateShareLinkInput, ShareLink } from "@risu/shared/share";

/** Lifetimes to pick from, in days; 0 is a link that stays valid until it is revoked */
export const shareExpiryDays = [0, 1, 7, 30, 90, 365] as const;

export const DEFAULT_SHARE_DAYS = 0;

export function shareLinkBody(days: number): CreateShareLinkInput {
  return days > 0 ? { expiresInDays: days } : {};
}

export type ShareLinkTiming = { kind: "never" } | { kind: "expired" | "expires"; iso: string };

/** Whether and when a link stops working; an expired link stays listed until it is revoked */
export function shareLinkTiming(link: Pick<ShareLink, "expiresAt" | "expired">): ShareLinkTiming {
  if (!link.expiresAt) return { kind: "never" };
  return { kind: link.expired ? "expired" : "expires", iso: link.expiresAt };
}
