import type { Collection, CollectionListItem, CollectionMembership, CollectionSummary, createCollectionSchema, updateCollectionSchema } from "@risu/shared/collection";
import type { BatchCollectionDeleteResult, BatchCollectionVisibility, BatchCollectionVisibilityResult } from "@risu/shared/collectionBatch";
import type { PicturePosition } from "@risu/shared/image";
import type { Page } from "@risu/shared/page";
import type { z } from "zod";
import { request } from "./client";

type CollectionInput = z.input<typeof createCollectionSchema>;
export type CollectionPatch = z.input<typeof updateCollectionSchema>;

const path = (id: string) => `/collections/${encodeURIComponent(id)}`;

/** The viewer's own collections and the ones they saved; saved ones that are gone come as stubs, last */
export async function listCollections(signal?: AbortSignal): Promise<CollectionListItem[]> {
  const { items } = await request<{ items: CollectionListItem[] }>("/collections", { signal });
  return items;
}

/** Public collections of everyone, or of one owner for their profile; `q` narrows by name */
export function listPublicCollections(query: { ownerId?: string; q?: string; page?: number; pageSize?: number } = {}, signal?: AbortSignal): Promise<Page<CollectionSummary>> {
  return request("/collections/public", { query, signal });
}

export function getCollection(id: string): Promise<Collection> {
  return request(path(id));
}

export function createCollection(input: CollectionInput): Promise<Collection> {
  return request("/collections", { method: "POST", body: input });
}

/** Saves all of it or nothing: details, who can see it, and which recipes are in it and in what order */
export function updateCollection(id: string, patch: CollectionPatch): Promise<Collection> {
  return request(path(id), { method: "PATCH", body: patch });
}

export function deleteCollection(id: string): Promise<void> {
  return request(path(id), { method: "DELETE" });
}

/** Replaces the collection's own cover picture; the answer is the collection with its new image version */
export function putCollectionCover(id: string, image: Blob): Promise<Collection> {
  return request(`${path(id)}/cover`, { method: "PUT", body: image });
}

/** Which part of its own cover shows where it is cropped */
export function putCollectionCoverPosition(id: string, position: PicturePosition): Promise<Collection> {
  return request(`${path(id)}/cover/position`, { method: "PUT", body: position });
}

/** Back to the automatic cover, the first recipe's picture */
export function deleteCollectionCover(id: string): Promise<Collection> {
  return request(`${path(id)}/cover`, { method: "DELETE" });
}

export function addCollectionRecipe(id: string, recipeId: string): Promise<Collection> {
  return request(`${path(id)}/recipes/${encodeURIComponent(recipeId)}`, { method: "PUT" });
}

export function removeCollectionRecipe(id: string, recipeId: string): Promise<void> {
  return request(`${path(id)}/recipes/${encodeURIComponent(recipeId)}`, { method: "DELETE" });
}

export function saveCollection(id: string): Promise<Collection> {
  return request(`${path(id)}/save`, { method: "PUT" });
}

export function unsaveCollection(id: string): Promise<void> {
  return request(`${path(id)}/save`, { method: "DELETE" });
}

/** All of the viewer's own collections, each with whether it holds the recipe */
export async function listRecipeCollections(recipeId: string, signal?: AbortSignal): Promise<CollectionMembership[]> {
  const { items } = await request<{ items: CollectionMembership[] }>(`/recipes/${encodeURIComponent(recipeId)}/collections`, { signal });
  return items;
}

/** Sets who can see several of the viewer's own collections: all of them or, when one is gone or someone else's, none */
export function changeCollectionsVisibility(changes: BatchCollectionVisibility["changes"]): Promise<BatchCollectionVisibilityResult> {
  return request("/collections/batch/visibility", { method: "POST", body: { changes } });
}

/** Deletes the viewer's own collections for good; other people's only leave the saved ones */
export function deleteCollections(collectionIds: string[]): Promise<BatchCollectionDeleteResult> {
  return request("/collections/batch/delete", { method: "POST", body: { collectionIds } });
}
