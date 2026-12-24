import type { PhotoChange } from "../utils/photos/photoEditor";
import { toast } from "@heroui/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { i18n } from "../i18n/i18n";
import { errorMessage } from "../utils/errorMessage";
import { compressRecipePhoto } from "../utils/photos/compressImage";
import { removalFor } from "../utils/photos/photoEditor";

interface PhotoEditor {
  /** Pending change of the cover, applied on save. */
  photoChange?: PhotoChange;
  /** A picked photo is still being compressed. */
  isCompressing: boolean;
  pick: (file: File) => Promise<void>;
  remove: () => void;
}

/**
 * The photo state of a form with a cover: the recipe editor and the collection. Only the latest pick applies: removing
 * the photo or leaving drops a pick that is still compressing.
 */
export function usePhotoEditor(hasCover: boolean): PhotoEditor {
  const [photoChange, setPhotoChange] = useState<PhotoChange>();
  const [isCompressing, setIsCompressing] = useState(false);
  const latestRequestRef = useRef(0);
  const previewUrlRef = useRef<string | undefined>(undefined);

  const setChange = useCallback((next: PhotoChange | undefined) => {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    previewUrlRef.current = next && next !== "remove" ? next.previewUrl : undefined;
    setPhotoChange(next);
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

  return { photoChange, isCompressing, pick, remove };
}
