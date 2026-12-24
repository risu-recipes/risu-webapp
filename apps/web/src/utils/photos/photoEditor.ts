import type { PicturePosition } from "@risu/shared/image";

/**
 * The pending change of a cover or step picture, applied on save: a picked photo (compressed, with an object
 * URL for the preview), or the removal of the stored one.
 */
export type PhotoChange = { set: Blob; previewUrl: string } | "remove";

/** What saving a form changes about its cover: the picture, and which part of it shows */
export interface CoverChange {
  photoChange?: PhotoChange;
  positionChange?: PicturePosition;
}

export const hasCoverChange = ({ photoChange, positionChange }: CoverChange) => photoChange !== undefined || positionChange !== undefined;

/** The change for removing the photo: nothing to delete when it was only chosen in this editor. */
export function removalFor(hasCover: boolean): PhotoChange | undefined {
  return hasCover ? "remove" : undefined;
}

/** The picture as it will be saved: the picked one, null after a removal, else the stored one. */
export function pictureSrc(stored: string | null, photoChange?: PhotoChange): string | null {
  if (photoChange === "remove") return null;
  return photoChange?.previewUrl ?? stored;
}

/** The requests that change the cover of one recipe or collection */
interface CoverRequests {
  put: (image: Blob) => Promise<unknown>;
  remove: () => Promise<unknown>;
  setPosition: (position: PicturePosition) => Promise<unknown>;
}

/** Sends the pending change; the position after the picture, as a new picture starts centred */
export async function saveCover({ put, remove, setPosition }: CoverRequests, { photoChange, positionChange }: CoverChange): Promise<void> {
  if (photoChange === "remove") await remove();
  else if (photoChange) await put(photoChange.set);
  if (positionChange) await setPosition(positionChange);
}
