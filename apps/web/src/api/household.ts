import type { CreatedHouseholdInvite, createHouseholdInviteSchema, createHouseholdSchema, Household, HouseholdInvite, HouseholdInvitee, HouseholdResponse, ReceivedHouseholdInvite, updateHouseholdSchema } from "@risu/shared/household";
import type { z } from "zod";
import { request } from "./client";

export async function getHousehold(): Promise<Household | null> {
  return (await request<HouseholdResponse>("/household")).household;
}

export async function createHousehold(body: z.input<typeof createHouseholdSchema>): Promise<Household> {
  return (await request<{ household: Household }>("/household", { method: "POST", body })).household;
}

export async function updateHousehold(patch: z.input<typeof updateHouseholdSchema>): Promise<Household> {
  return (await request<{ household: Household }>("/household", { method: "PATCH", body: patch })).household;
}

export function leaveHousehold(): Promise<void> {
  return request("/household/leave", { method: "POST" });
}

export async function removeMember(userId: string): Promise<Household> {
  return (await request<{ household: Household }>(`/household/members/${encodeURIComponent(userId)}`, { method: "DELETE" })).household;
}

export async function handOverManager(userId: string): Promise<Household> {
  return (await request<{ household: Household }>("/household/manager", { method: "POST", body: { userId } })).household;
}

/** Manager only */
export async function listInvites(): Promise<HouseholdInvite[]> {
  return (await request<{ invites: HouseholdInvite[] }>("/household/invites")).invites;
}

/** Up to 8 matches by username prefix or name substring (manager only) */
export async function searchInvitees(query: string, signal?: AbortSignal): Promise<HouseholdInvitee[]> {
  return (await request<{ users: HouseholdInvitee[] }>("/household/invitees", { query: { query }, signal })).users;
}

/** Without email or username, anyone with the link can join */
export async function createInvite(body: z.input<typeof createHouseholdInviteSchema> = {}): Promise<CreatedHouseholdInvite> {
  return (await request<{ invite: CreatedHouseholdInvite }>("/household/invites", { method: "POST", body })).invite;
}

export function revokeInvite(id: string): Promise<void> {
  return request(`/household/invites/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export async function listReceivedInvites(): Promise<ReceivedHouseholdInvite[]> {
  return (await request<{ invites: ReceivedHouseholdInvite[] }>("/household/invites/received")).invites;
}

export async function lookupInvite(token: string): Promise<ReceivedHouseholdInvite> {
  return (await request<{ invite: ReceivedHouseholdInvite }>("/household/invites/lookup", { query: { token } })).invite;
}

export async function acceptInviteByToken(token: string): Promise<Household> {
  return (await request<{ household: Household }>("/household/invites/accept", { method: "POST", body: { token, confirm: true } })).household;
}

export async function acceptInvite(id: string): Promise<Household> {
  return (await request<{ household: Household }>(`/household/invites/${encodeURIComponent(id)}/accept`, { method: "POST", body: { confirm: true } })).household;
}

export function declineInvite(id: string): Promise<void> {
  return request(`/household/invites/${encodeURIComponent(id)}/decline`, { method: "POST" });
}
