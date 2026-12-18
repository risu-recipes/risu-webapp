import { z } from "zod";
import { isTimeZone } from "./user";
import { normalizeUsername } from "./username";

export const householdRoles = ["manager", "member"] as const;
export type HouseholdRole = (typeof householdRoles)[number];

export const maxHouseholdNameLength = 50;
export const defaultHouseholdInviteDays = 7;
export const maxHouseholdInviteDays = 30;

const name = z.string().trim().min(1).max(maxHouseholdNameLength);
const timezone = z
  .string()
  .max(64)
  .refine(isTimeZone, "Unknown time zone");

/** Body of `POST /api/v1/household`; the time zone defaults to the server's */
export const createHouseholdSchema = z.strictObject({ name, timezone: timezone.optional() });

/** Body of `PATCH /api/v1/household` (manager); send only what changes */
export const updateHouseholdSchema = z
  .strictObject({ name, timezone })
  .partial()
  .refine((patch) => Object.keys(patch).length > 0, "Send at least one field");

/** A username someone typed to find a person: matched exactly, in any case, so it is only trimmed and lower-cased */
const typedUsername = z.string().trim().min(1).max(100).transform(normalizeUsername);

/**
 * Body of `POST /api/v1/household/invites`. With `userId`, `username` or `email` only that person can accept;
 * without, whoever has the link
 */
export const createHouseholdInviteSchema = z
  .strictObject({
    userId: z.string().min(1).max(64),
    username: typedUsername,
    email: z.email().max(254),
    expiresInDays: z.number().int().min(1).max(maxHouseholdInviteDays),
  })
  .partial()
  .refine((body) => [body.userId, body.username, body.email].filter(Boolean).length <= 1, "Send one of userId, username or email, not several");

export const minInviteeSearchLength = 2;
export const maxInviteeResults = 8;

/** What people type to find someone to invite: trimmed, without a leading "@" (the field shows one), lower case */
export function inviteeSearchTerm(typed: string): string {
  return typed.trim().replace(/^@/, "").trim().toLowerCase();
}

/** Query of `GET /api/v1/household/invitees`: part of a username or name, at least 2 characters once cleaned */
export const householdInviteeSearchSchema = z.object({
  query: z.string().max(100).transform(inviteeSearchTerm).pipe(z.string().min(minInviteeSearchLength)),
});

/** Body of the accept endpoints: joining must be confirmed explicitly, after the person has seen what is shared */
export const acceptHouseholdInviteSchema = z.strictObject({ confirm: z.literal(true) });

/** Body of `POST /api/v1/household/invites/accept` (invite link) */
export const acceptHouseholdLinkSchema = z.strictObject({ token: z.string().min(1).max(200), confirm: z.literal(true) });

/** Body of `POST /api/v1/household/manager` */
export const handOverSchema = z.strictObject({ userId: z.string().min(1).max(64) });

export interface HouseholdMember {
  userId: string;
  username: string;
  displayName: string;
  /** Only avatars this server serves */
  avatarUrl: string | null;
  role: HouseholdRole;
  /** ISO time */
  joinedAt: string;
}

/** The viewer's household; members are listed longest-standing first */
export interface Household {
  id: string;
  name: string;
  timezone: string;
  createdAt: string;
  /** The viewer's own role */
  role: HouseholdRole;
  members: HouseholdMember[];
}

/** What `GET /api/v1/household` returns */
export interface HouseholdResponse {
  household: Household | null;
}

export const householdInviteStatuses = ["open", "used", "declined", "revoked", "expired"] as const;
export type HouseholdInviteStatus = (typeof householdInviteStatuses)[number];

/** A person as an invite names them: enough for a row with avatar, name and @username */
export interface HouseholdInviteUser {
  userId: string;
  username: string;
  displayName: string;
  /** Only avatars this server serves */
  avatarUrl: string | null;
}

/**
 * One person `GET /api/v1/household/invitees` finds. `member`: already in your household (that includes you);
 * `invited`: has an open invite from it already
 */
export interface HouseholdInvitee extends HouseholdInviteUser {
  status: "invitable" | "member" | "invited";
}

/** An invite as the manager sees it */
export interface HouseholdInvite {
  id: string;
  status: HouseholdInviteStatus;
  /** Set when only one person can accept */
  targetUserId: string | null;
  /** Who it is for, when invited by user id or username; never for an email invite (that would tell whose address it is) */
  targetUser: HouseholdInviteUser | null;
  targetEmail: string | null;
  createdAt: string;
  expiresAt: string;
}

/** Returned once, when the invite is created: the token is not stored in the clear */
export interface CreatedHouseholdInvite extends HouseholdInvite {
  token: string;
  /** `<public_url>/household/join?token=...`; the web app shows what is shared and asks to confirm */
  link: string;
}

/** An invite as the invitee sees it, enough to explain what they are joining */
export interface ReceivedHouseholdInvite {
  id: string;
  householdName: string;
  invitedBy: string;
  memberCount: number;
  expiresAt: string;
}
