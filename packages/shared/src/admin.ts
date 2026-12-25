import type { Page } from "./page";
import type { UserRole } from "./user";
import { z } from "zod";
import { maxSearchLength, pageFields } from "./schemaParts";
import { userRoles } from "./user";

/** The sign-up invite token travels in this header (sign-up and OIDC sign-in) */
export const inviteHeader = "x-invite-token";

export interface AdminUser {
  id: string;
  email: string;
  name: string;
  username: string;
  displayName: string | null;
  /** Unverified accounts cannot take a provider login in SSO-only mode; an admin can mark them verified */
  emailVerified: boolean;
  role: UserRole;
  /** Whether the account asks for a code at sign-in; an admin can turn it off for someone who lost the authenticator */
  twoFactorEnabled: boolean;
  banned: boolean;
  banReason: string | null;
  /** ISO time; null for a permanent ban */
  banExpires: string | null;
  createdAt: string;
  /** Counts only, admins never see the content of private recipes */
  recipeCount: number;
}

export const inviteStatuses = ["open", "used", "expired", "revoked"] as const;
export type InviteStatus = (typeof inviteStatuses)[number];

/** The longest page of the admin user list */
export const maxAdminPageSize = 100;
export const maxInviteDays = 90;

export const userFilters = ["admins", "suspended"] as const;
export type UserFilter = (typeof userFilters)[number];

/** The list of `GET /api/v1/admin/users`; `counts` are those of the three filters for the current search */
export interface AdminUserPage extends Page<AdminUser> {
  counts: { all: number; admins: number; suspended: number };
}

/**
 * Query of `GET /api/v1/admin/users`; `q` matches email, name, display name and username,
 * `filter` keeps the admins or the accounts that are suspended right now
 */
export const userListQuerySchema = z.object({
  q: z.string().max(maxSearchLength).optional(),
  filter: z.enum(userFilters).optional(),
  ...pageFields({ size: 25, max: maxAdminPageSize }),
});

/** Body of `PUT /api/v1/admin/users/:id/role` */
export const userRoleInputSchema = z.strictObject({ role: z.enum(userRoles) });

/** Body of `POST /api/v1/admin/users/:id/ban`; permanent without `expiresAt` */
export const banInputSchema = z.strictObject({ reason: z.string().trim().max(200).optional(), expiresAt: z.iso.datetime().optional() });

/** Query of `GET /api/v1/admin/invites` */
export const inviteListQuerySchema = z.strictObject({ status: z.enum(inviteStatuses).optional() });

/** Body of `POST /api/v1/admin/invites`; with an email only that address can use the invite */
export const inviteInputSchema = z.strictObject({
  email: z.email().max(254).optional(),
  expiresInDays: z.number().int().min(1).max(maxInviteDays).optional(),
});

export interface AdminInvite {
  id: string;
  email: string | null;
  status: InviteStatus;
  createdAt: string;
  expiresAt: string;
  usedAt: string | null;
  usedBy: string | null;
  revokedAt: string | null;
}

/** Answer of `GET /api/v1/invites/:token`, for whoever has the link */
export interface InviteCheck {
  valid: boolean;
  /** The address the invite was made for; the account must use it */
  email: string | null;
  /** Who made the invite, as others see them; null when they are gone */
  invitedBy: string | null;
}

/** Creating an invite is the only time the link is visible */
export interface CreatedInvite extends AdminInvite {
  link: string;
  /** `sent` when the invite is for an email address and SMTP is on; `failed` keeps the invite, the link can still be shared */
  emailStatus: "sent" | "failed" | "not_sent";
}

export interface AdminOverview {
  users: number;
  admins: number;
  openInvites: number;
  /** Reported targets with at least one open report (what the Reports tab counts) */
  openReports: number;
  recipes: number;
  storageBytes: number;
  version: string;
}

export interface ResetLink {
  /** The link for the admin to pass on; null when it was mailed to the user (email is set up) */
  link: string | null;
  expiresAt: string;
}
