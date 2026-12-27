import type { PicturePosition } from "@risu/shared/image";

/** The change is only applied when the form is saved */
export type PhotoChange = { set: Blob; previewUrl: string } | "remove";

export interface CoverChange {
  photoChange?: PhotoChange;
  positionChange?: PicturePosition;
}

export const hasCoverChange = ({ photoChange, positionChange }: CoverChange) => photoChange !== undefined || positionChange !== undefined;

/** The change for removing the photo: nothing to delete when it was only chosen in this editor. */
export function removalFor(hasCover: boolean): PhotoChange | undefined {
  return hasCover ? "remove" : undefined;
}

export function pictureSrc(stored: string | null, photoChange?: PhotoChange): string | null {
  if (photoChange === "remove") return null;
  return photoChange?.previewUrl ?? stored;
}

interface CoverRequests {
  put: (image: Blob) => Promise<unknown>;
  remove: () => Promise<unknown>;
  setPosition: (position: PicturePosition) => Promise<unknown>;
}

/** The position is sent after the picture, as a new picture starts centred */
export async function saveCover({ put, remove, setPosition }: CoverRequests, { photoChange, positionChange }: CoverChange): Promise<void> {
  if (photoChange === "remove") await remove();
  else if (photoChange) await put(photoChange.set);
  if (positionChange) await setPosition(positionChange);
}
