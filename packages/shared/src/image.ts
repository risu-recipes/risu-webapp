import type { RecipeMeta } from "./recipe";

/** Where the browser loads images from; the server decides per request whether the viewer may see them */
const imagesBase = "/api/v1/images";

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

export function avatarUrl(user: { image: string | null }): string | null {
  return user.image;
}
