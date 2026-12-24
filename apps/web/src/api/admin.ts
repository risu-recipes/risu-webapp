import type { AdminInvite, AdminOverview, AdminUser, AdminUserPage, CreatedInvite, inviteInputSchema, InviteStatus, ResetLink, UserFilter } from "@risu/shared/admin";
import type { AdminSettings, InstanceSettings } from "@risu/shared/instance";
import type { UserRole } from "@risu/shared/user";
import type { z } from "zod";
import { request } from "./client";

const userPath = (id: string) => `/admin/users/${encodeURIComponent(id)}`;

export function getOverview(): Promise<AdminOverview> {
  return request("/admin/overview");
}

export function getAdminSettings(): Promise<AdminSettings> {
  return request("/admin/settings");
}

export function saveAdminSettings(patch: Partial<InstanceSettings>): Promise<AdminSettings> {
  return request("/admin/settings", { method: "PATCH", body: patch });
}

/** Sends a mail to the signed-in admin; resolves with the address it went to */
export async function sendTestEmail(): Promise<string> {
  return (await request<{ sentTo: string }>("/admin/settings/test-email", { method: "POST" })).sentTo;
}

export function listUsers(query: { q?: string; filter?: UserFilter; page: number; pageSize: number }): Promise<AdminUserPage> {
  return request("/admin/users", { query });
}

export function getUser(id: string): Promise<AdminUser> {
  return request(userPath(id));
}

export function setUserRole(id: string, role: UserRole): Promise<AdminUser> {
  return request(`${userPath(id)}/role`, { method: "PUT", body: { role } });
}

/** Without `expiresAt` the ban has no end */
export function banUser(id: string, ban: { reason?: string; expiresAt?: string }): Promise<AdminUser> {
  return request(`${userPath(id)}/ban`, { method: "POST", body: ban });
}

export function unbanUser(id: string): Promise<AdminUser> {
  return request(`${userPath(id)}/unban`, { method: "POST" });
}

export async function deleteUser(id: string): Promise<void> {
  await request(userPath(id), { method: "DELETE" });
}

export function createResetLink(id: string): Promise<ResetLink> {
  return request(`${userPath(id)}/reset-link`, { method: "POST" });
}

export function markEmailVerified(id: string): Promise<AdminUser> {
  return request(`${userPath(id)}/verify-email`, { method: "POST" });
}

export function turnOffUserTwoFactor(id: string): Promise<AdminUser> {
  return request(`${userPath(id)}/turn-off-two-factor`, { method: "POST" });
}

export async function logOutUserEverywhere(id: string): Promise<void> {
  await request(`${userPath(id)}/revoke-sessions`, { method: "POST" });
}

export async function listInvites(status?: InviteStatus): Promise<AdminInvite[]> {
  return (await request<{ items: AdminInvite[] }>("/admin/invites", { query: { status } })).items;
}

export function createInvite(invite: z.input<typeof inviteInputSchema>): Promise<CreatedInvite> {
  return request("/admin/invites", { method: "POST", body: invite });
}

export function revokeInvite(id: string): Promise<AdminInvite> {
  return request(`/admin/invites/${encodeURIComponent(id)}`, { method: "DELETE" });
}
