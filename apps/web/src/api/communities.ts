import type { AdminCommunities, AdminCommunity, CommunityAddress, CommunityName, CommunityPreview, CommunityRecipe, CommunityReportInput, CreatedCommunityInvite } from "@risu/shared/community";
import type { Recipe } from "@risu/shared/recipe";
import { isSourceKey } from "@risu/shared/source";
import { request } from "./client";

/** Recipes of sources have the same shape, but routes of their own that work without communities */
const recipePath = (serverKey: string, id: string) => `${isSourceKey(serverKey) ? "/sources" : "/communities/servers"}/${encodeURIComponent(serverKey)}/recipes/${encodeURIComponent(id)}`;

export async function listCommunities(): Promise<CommunityName[]> {
  return (await request<{ items: CommunityName[] }>("/communities")).items;
}

export function getCommunityRecipe(serverKey: string, id: string): Promise<CommunityRecipe> {
  return request(recipePath(serverKey, id));
}

export function copyCommunityRecipe(serverKey: string, id: string): Promise<Recipe> {
  return request(`${recipePath(serverKey, id)}/copy`, { method: "POST" });
}

export function reportCommunityRecipe(serverKey: string, id: string, report: CommunityReportInput): Promise<void> {
  return request(`${recipePath(serverKey, id)}/report`, { method: "POST", body: report });
}

const admin = "/admin/communities";
const communityPath = (id: string) => `${admin}/${encodeURIComponent(id)}`;
const serverPath = (id: string, key: string) => `${communityPath(id)}/servers/${encodeURIComponent(key)}`;

export function listAdminCommunities(): Promise<AdminCommunities> {
  return request(admin);
}

export function getAdminCommunity(id: string): Promise<AdminCommunity> {
  return request(communityPath(id));
}

export function checkCommunityAddress(): Promise<CommunityAddress> {
  return request(`${admin}/address`);
}

export function createCommunity(name: string): Promise<AdminCommunity> {
  return request(admin, { method: "POST", body: { name } });
}

export function previewCommunity(link: string): Promise<CommunityPreview> {
  return request(`${admin}/preview`, { method: "POST", body: { link } });
}

export function joinCommunity(link: string): Promise<AdminCommunity> {
  return request(`${admin}/join`, { method: "POST", body: { link } });
}

export function inviteServer(id: string, label: string): Promise<CreatedCommunityInvite> {
  return request(`${communityPath(id)}/invites`, { method: "POST", body: { label } });
}

export function revokeServerInvite(id: string, inviteId: string): Promise<void> {
  return request(`${communityPath(id)}/invites/${encodeURIComponent(inviteId)}`, { method: "DELETE" });
}

export function makeServerAdmin(id: string, key: string): Promise<AdminCommunity> {
  return request(`${serverPath(id, key)}/make-admin`, { method: "POST" });
}

export function removeServer(id: string, key: string): Promise<AdminCommunity> {
  return request(serverPath(id, key), { method: "DELETE" });
}

export function leaveCommunity(id: string): Promise<void> {
  return request(`${communityPath(id)}/leave`, { method: "POST" });
}
