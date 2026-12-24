import type { PicturePosition } from "@risu/shared/image";
import type { CoverChange, PhotoChange } from "../utils/photos/photoEditor";
import { toast } from "@heroui/react";
import { centredPosition } from "@risu/shared/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { i18n } from "../i18n/i18n";
import { errorMessage } from "../utils/errorMessage";
import { compressRecipePhoto } from "../utils/photos/compressImage";
import { removalFor } from "../utils/photos/photoEditor";
import { isSamePosition } from "../utils/photos/picturePosition";

/** Its change is pending until the form is saved */
interface PhotoEditor extends CoverChange {
  /** Which part of the cover shows, with the pending change */
  position: PicturePosition;
  /** A picked photo is still being compressed. */
  isCompressing: boolean;
  pick: (file: File) => Promise<void>;
  remove: () => void;
  adjust: (position: PicturePosition) => void;
}

/**
 * The photo state of a form with a cover: the recipe editor and the collection. Only the latest pick applies: removing
 * the photo or leaving drops a pick that is still compressing.
 */
export function usePhotoEditor({ hasCover, coverPosition }: { hasCover: boolean; coverPosition: PicturePosition }): PhotoEditor {
  const [photoChange, setPhotoChange] = useState<PhotoChange>();
  const [adjusted, setAdjusted] = useState<PicturePosition>();
  const [isCompressing, setIsCompressing] = useState(false);
  const latestRequestRef = useRef(0);
  const previewUrlRef = useRef<string | undefined>(undefined);

  const setChange = useCallback((next: PhotoChange | undefined) => {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    previewUrlRef.current = next && next !== "remove" ? next.previewUrl : undefined;
    setPhotoChange(next);
    // It belonged to the picture before
    setAdjusted(undefined);
  }, []);

  useEffect(() => () => {
    latestRequestRef.current += 1;
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
  }, []);

  // Stable, so the photo section can skip rendering while the form is typed in
  const pick = useCallback(async (file: File) => {
    latestRequestRef.current += 1;
    const request = latestRequestRef.current;
    setIsCompressing(true);
    try {
      const photo = await compressRecipePhoto(file);
      if (request === latestRequestRef.current) setChange({ set: photo, previewUrl: URL.createObjectURL(photo) });
    } catch (error) {
      if (request === latestRequestRef.current) {
        toast.danger(errorMessage(error, i18n.t("editor:photo.errors.processFailed")));
      }
    } finally {
      if (request === latestRequestRef.current) setIsCompressing(false);
    }
  }, [setChange]);

  const remove = useCallback(() => {
    // Drops a pick that is still compressing
    latestRequestRef.current += 1;
    setIsCompressing(false);
    setChange(removalFor(hasCover));
  }, [hasCover, setChange]);

  const start = photoChange ? centredPosition : coverPosition;
  const position = adjusted ?? start;
  return { photoChange, position, positionChange: isSamePosition(position, start) ? undefined : position, isCompressing, pick, remove, adjust: setAdjusted };
}
