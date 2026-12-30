import type { DietaryNeeds } from "./foods/dietaryNeeds";
import { z } from "zod";
import { idSchema } from "./schemaParts";
import { normalizeUsername } from "./username";

export const householdRoles = ["manager", "member"] as const;
export type HouseholdRole = (typeof householdRoles)[number];

export const maxHouseholdNameLength = 50;
export const defaultHouseholdInviteDays = 7;
export const maxHouseholdInviteDays = 30;

const name = z.string().trim().min(1).max(maxHouseholdNameLength);

export const createHouseholdSchema = z.strictObject({ name });

/** Manager only */
export const updateHouseholdSchema = z.strictObject({ name });

/** Matched exactly, any case */
const typedUsername = z.string().trim().min(1).max(100).transform(normalizeUsername);

/** With `userId`, `username` or `email` only they can accept; else anyone with the link */
export const createHouseholdInviteSchema = z
  .strictObject({
    userId: idSchema,
    username: typedUsername,
    email: z.email().max(254),
    expiresInDays: z.number().int().min(1).max(maxHouseholdInviteDays),
  })
  .partial()
  .refine((body) => [body.userId, body.username, body.email].filter(Boolean).length <= 1, "Send one of userId, username or email, not several");

export const minInviteeSearchLength = 2;
export const maxInviteeResults = 8;

/** Without a leading "@" (the field shows one) */
export function inviteeSearchTerm(typed: string): string {
  return typed.trim().replace(/^@/, "").trim().toLowerCase();
}

export const householdInviteeSearchSchema = z.object({
  query: z.string().max(100).transform(inviteeSearchTerm).pipe(z.string().min(minInviteeSearchLength)),
});

/** Joining needs explicit confirmation, after seeing what is shared */
export const acceptHouseholdInviteSchema = z.strictObject({ confirm: z.literal(true) });

export const householdLinkSchema = z.object({ token: z.string().min(1).max(200) });

export const acceptHouseholdLinkSchema = z.strictObject({ token: z.string().min(1).max(200), confirm: z.literal(true) });

export const handOverSchema = z.strictObject({ userId: idSchema });

export interface HouseholdMember {
  userId: string;
  username: string;
  displayName: string;
  /** Only avatars this server serves */
  avatarUrl: string | null;
  role: HouseholdRole;
  dietaryNeeds: DietaryNeeds;
  /** ISO */
  joinedAt: string;
}

/** Longest-standing members first */
export interface Household {
  id: string;
  name: string;
  createdAt: string;
  role: HouseholdRole;
  members: HouseholdMember[];
}

export interface HouseholdResponse {
  household: Household | null;
}

export const householdInviteStatuses = ["open", "used", "declined", "revoked", "expired"] as const;
export type HouseholdInviteStatus = (typeof householdInviteStatuses)[number];

export interface HouseholdInviteUser {
  userId: string;
  username: string;
  displayName: string;
  /** Only avatars this server serves */
  avatarUrl: string | null;
}

/** `member` includes yourself; `invited`: has an open invite */
export interface HouseholdInvitee extends HouseholdInviteUser {
  status: "invitable" | "member" | "invited";
}

export interface HouseholdInvite {
  id: string;
  status: HouseholdInviteStatus;
  targetUserId: string | null;
  /** Never for email invites: it would reveal whose address it is */
  targetUser: HouseholdInviteUser | null;
  targetEmail: string | null;
  createdAt: string;
  expiresAt: string;
}

/** Returned once: the token is not stored in the clear */
export interface CreatedHouseholdInvite extends HouseholdInvite {
  token: string;
  /** `<public_url>/household/join?token=...` */
  link: string;
}

/** What the invitee sees, enough to explain what they are joining */
export interface ReceivedHouseholdInvite {
  id: string;
  householdName: string;
  invitedBy: string;
  memberCount: number;
  expiresAt: string;
}
