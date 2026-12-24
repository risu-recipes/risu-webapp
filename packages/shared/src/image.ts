import type { RecipeMeta } from "./recipe";
import { z } from "zod";

/** Where the browser loads images from; the server decides per request whether the viewer may see them */
const imagesBase = "/api/v1/images";

const percent = z.number().int().min(0).max(100);

/**
 * Which part of a cover shows where it is cropped, in percent from the left and the top as in CSS `object-position`: pictures
 * are stored whole, and every place crops them to its own shape. Body of `PUT /api/v1/recipes/:id/cover/position` and
 * `PUT /api/v1/collections/:id/cover/position`
 */
export const picturePositionSchema = z.strictObject({ x: percent, y: percent });
export type PicturePosition = z.output<typeof picturePositionSchema>;

/** Where every new picture starts */
export const centredPosition: PicturePosition = { x: 50, y: 50 };

type CoverSource = Pick<RecipeMeta, "id" | "hasCover" | "imageVersion">;
type StepSource = Pick<RecipeMeta, "id" | "stepPictureIds" | "imageVersion">;

/** The `v` makes the URL change with the image, so browsers may cache it for good */
export function recipeCoverUrl(recipe: CoverSource, size: "thumb" | "cover"): string | null {
  if (!recipe.hasCover) {
    return null;
  }
  const file = size === "thumb" ? "cover-thumb" : "cover";
  return `${imagesBase}/recipes/${encodeURIComponent(recipe.id)}/${file}?v=${recipe.imageVersion}`;
}

/** The collection's own cover picture, or null when it has none (it shows its first recipe's picture then) */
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

/** The URL the server stores as the user's `image` when they upload an avatar */
export function avatarUrlFor(userId: string, version: number): string {
  return `${imagesBase}/avatars/${encodeURIComponent(userId)}?v=${version}`;
}

const ownAvatarPattern = /^\/api\/v1\/images\/avatars\/[\w-]+\?v=\d+$/;

/** An avatar this server serves has this URL; `image` may also be a picture from a login provider */
export function isOwnAvatarUrl(image: string | null | undefined): boolean {
  return Boolean(image && ownAvatarPattern.test(image));
}
