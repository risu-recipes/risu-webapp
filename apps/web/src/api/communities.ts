import type { AdminCommunities, AdminCommunity, CommunityAddress, CommunityName, CommunityPreview, CommunityRecipe, CommunityReportInput, CreatedCommunityInvite } from "@risu/shared/community";
import type { Recipe } from "@risu/shared/recipe";
import { request } from "./client";

const recipePath = (serverKey: string, id: string) => `/communities/servers/${encodeURIComponent(serverKey)}/recipes/${encodeURIComponent(id)}`;

/** The communities this server is in, for the filter in Discover */
export async function listCommunities(): Promise<CommunityName[]> {
  return (await request<{ items: CommunityName[] }>("/communities")).items;
}

/** The whole recipe, which this server asks the other one for */
export function getCommunityRecipe(serverKey: string, id: string): Promise<CommunityRecipe> {
  return request(recipePath(serverKey, id));
}

/** An own private copy with its pictures */
export function copyCommunityRecipe(serverKey: string, id: string): Promise<Recipe> {
  return request(`${recipePath(serverKey, id)}/copy`, { method: "POST" });
}

/** Goes to the admins of the other server */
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

/** Whether other servers can probably reach this one */
export function checkCommunityAddress(): Promise<CommunityAddress> {
  return request(`${admin}/address`);
}

export function createCommunity(name: string): Promise<AdminCommunity> {
  return request(admin, { method: "POST", body: { name } });
}

/** What an invite link leads to, before joining */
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
