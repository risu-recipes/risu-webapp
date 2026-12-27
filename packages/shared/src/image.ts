import type { RecipeMeta } from "./recipe";
import { z } from "zod";

/** The server checks per request who may see them */
const imagesBase = "/api/v1/images";

const percent = z.number().int().min(0).max(100);

/** Crop focus in percent, as CSS `object-position`; pictures are stored whole. Body of `PUT .../cover/position`. */
export const picturePositionSchema = z.strictObject({ x: percent, y: percent });
export type PicturePosition = z.output<typeof picturePositionSchema>;

export const centredPosition: PicturePosition = { x: 50, y: 50 };

type CoverSource = Pick<RecipeMeta, "id" | "hasCover" | "imageVersion">;
type StepSource = Pick<RecipeMeta, "id" | "stepPictureIds" | "imageVersion">;

/** `v` changes with the image, so browsers may cache for good */
export function recipeCoverUrl(recipe: CoverSource, size: "thumb" | "cover"): string | null {
  if (!recipe.hasCover) {
    return null;
  }
  const file = size === "thumb" ? "cover-thumb" : "cover";
  return `${imagesBase}/recipes/${encodeURIComponent(recipe.id)}/${file}?v=${recipe.imageVersion}`;
}

/** Null without an own cover (first recipe's picture is shown) */
export function collectionCoverUrl(collection: { id: string; hasCover: boolean; imageVersion: number }, size: "thumb" | "cover"): string | null {
  if (!collection.hasCover) {
    return null;
  }
  const file = size === "thumb" ? "cover-thumb" : "cover";
  return `${imagesBase}/collections/${encodeURIComponent(collection.id)}/${file}?v=${collection.imageVersion}`;
}

export function stepPictureUrl(recipe: StepSource, stepId: string): string | null {
  if (!recipe.stepPictureIds.includes(stepId)) {
    return null;
  }
  return `${imagesBase}/recipes/${encodeURIComponent(recipe.id)}/steps/${encodeURIComponent(stepId)}?v=${recipe.imageVersion}`;
}

/** Stored as `image` on upload */
export function avatarUrlFor(userId: string, version: number): string {
  return `${imagesBase}/avatars/${encodeURIComponent(userId)}?v=${version}`;
}

const ownAvatarPattern = /^\/api\/v1\/images\/avatars\/[\w-]+\?v=\d+$/;

/** `image` may also be a login provider's picture */
export function isOwnAvatarUrl(image: string | null | undefined): boolean {
  return Boolean(image && ownAvatarPattern.test(image));
}
