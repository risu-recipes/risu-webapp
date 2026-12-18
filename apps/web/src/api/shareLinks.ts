import type { CreatedShareLink, CreateShareLinkInput, MyShareLink, SharedRecipe, ShareLink } from "@risu/shared/share";
import { request } from "./client";

const linksPath = (recipeId: string) => `/recipes/${encodeURIComponent(recipeId)}/share-links`;

export function createShareLink(recipeId: string, body: CreateShareLinkInput): Promise<CreatedShareLink> {
  return request(linksPath(recipeId), { method: "POST", body });
}

export async function listRecipeShareLinks(recipeId: string): Promise<ShareLink[]> {
  return (await request<{ items: ShareLink[] }>(linksPath(recipeId))).items;
}

export function revokeShareLink(recipeId: string, linkId: string): Promise<void> {
  return request(`${linksPath(recipeId)}/${encodeURIComponent(linkId)}`, { method: "DELETE" });
}

export async function listMyShareLinks(): Promise<MyShareLink[]> {
  return (await request<{ items: MyShareLink[] }>("/me/share-links")).items;
}

/** The recipe behind a link, without a session; rejects with a 404 once the link is dead */
export function getSharedRecipe(token: string, signal?: AbortSignal): Promise<SharedRecipe> {
  return request(`/shared/${encodeURIComponent(token)}`, { signal });
}
