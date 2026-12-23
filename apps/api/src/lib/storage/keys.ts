import type { ImageOwnerType } from "../../db/schema/images";

/** What an image is, which decides where it lives (layout: docs/self-hosting-plan.md, "Image storage") */
export type ImageRef =
  | { kind: "cover" | "cover-thumb"; recipeId: string } |
  { kind: "step"; recipeId: string; stepId: string } |
  { kind: "avatar"; userId: string } |
  { kind: "collection-cover" | "collection-cover-thumb"; collectionId: string };

const safeId = /^[\w-]+$/;

/** Whether `id` may be part of a storage key; ids from URLs are checked with this first */
export function isSafeId(id: string): boolean {
  return safeId.test(id);
}

function checked(id: string): string {
  if (!safeId.test(id)) {
    throw new Error(`Invalid id for a storage key: ${JSON.stringify(id)}`);
  }
  return id;
}

/** Folder holding everything of one recipe */
export function recipeFolder(recipeId: string): string {
  return `recipes/${checked(recipeId)}`;
}

/** Folder holding the pictures of one collection */
export function collectionFolder(collectionId: string): string {
  return `collections/${checked(collectionId)}`;
}

export function imageKey(ref: ImageRef): string {
  switch (ref.kind) {
    case "cover":
      return `${recipeFolder(ref.recipeId)}/cover.webp`;
    case "cover-thumb":
      return `${recipeFolder(ref.recipeId)}/cover-thumb.webp`;
    case "step":
      return `${recipeFolder(ref.recipeId)}/steps/${checked(ref.stepId)}.webp`;
    case "avatar":
      return `avatars/${checked(ref.userId)}.webp`;
    case "collection-cover":
      return `${collectionFolder(ref.collectionId)}/cover.webp`;
    case "collection-cover-thumb":
      return `${collectionFolder(ref.collectionId)}/cover-thumb.webp`;
  }
}

export function imageOwner(ref: ImageRef): { ownerType: ImageOwnerType; ownerId: string } {
  if (ref.kind === "avatar") return { ownerType: "user", ownerId: ref.userId };
  if ("collectionId" in ref) return { ownerType: "collection", ownerId: ref.collectionId };
  return { ownerType: "recipe", ownerId: ref.recipeId };
}

export function imageStepId(ref: ImageRef): string | null {
  return ref.kind === "step" ? ref.stepId : null;
}
