import { deleteCover, putCover } from "../../../api/images";

/**
 * The pending change of a recipe's cover, applied on save: a picked photo (compressed, with an object
 * URL for the preview), or the removal of the stored one.
 */
export type PhotoChange = { set: Blob; previewUrl: string } | "remove";

/** Whether the recipe has a cover, counting the pending change. */
export function hasUpload(hasCover: boolean, photoChange?: PhotoChange): boolean {
  return photoChange ? photoChange !== "remove" : hasCover;
}

/** The change for removing the photo: nothing to delete when it was only chosen in this editor. */
export function removalFor(hasCover: boolean): PhotoChange | undefined {
  return hasCover ? "remove" : undefined;
}

/** What the preview shows instead of the stored cover: the picked photo, null after a removal, undefined without a change. */
export function previewSrc(photoChange?: PhotoChange): string | null | undefined {
  if (photoChange === "remove") return null;
  return photoChange?.previewUrl;
}

/** Uploads or deletes the cover as the pending change says; no change does nothing. */
export async function saveCover(recipeId: string, photoChange?: PhotoChange): Promise<void> {
  if (photoChange === "remove") {
    await deleteCover(recipeId);
  } else if (photoChange) {
    await putCover(recipeId, photoChange.set);
  }
}
