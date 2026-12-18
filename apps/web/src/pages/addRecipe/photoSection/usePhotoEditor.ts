import type { PhotoChange } from "../utils/photoEditor";
import { toast } from "@heroui/react";
import { useEffect, useRef, useState } from "react";
import { i18n } from "../../../i18n/i18n";
import { errorMessage } from "../../../utils/errorMessage";
import { compressRecipePhoto } from "../../../utils/imageUtils/compressImage";
import { removalFor } from "../utils/photoEditor";

interface PhotoEditor {
  /** Pending change of the cover, applied on save. */
  photoChange?: PhotoChange;
  /** A picked photo is still being compressed. */
  isCompressing: boolean;
  pick: (file: File) => Promise<void>;
  remove: () => void;
}

/**
 * The photo state of the recipe editor. Only the latest pick applies: removing
 * the photo or leaving drops a pick that is still compressing.
 */
export function usePhotoEditor(hasCover: boolean): PhotoEditor {
  const [photoChange, setPhotoChange] = useState<PhotoChange>();
  const [isCompressing, setIsCompressing] = useState(false);
  const latestRequestRef = useRef(0);
  const previewUrlRef = useRef<string | undefined>(undefined);

  const setChange = (next: PhotoChange | undefined) => {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    previewUrlRef.current = next && next !== "remove" ? next.previewUrl : undefined;
    setPhotoChange(next);
  };

  useEffect(() => () => {
    latestRequestRef.current += 1;
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
  }, []);

  const pick = async (file: File) => {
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
  };

  const remove = () => {
    // Drops a pick that is still compressing
    latestRequestRef.current += 1;
    setIsCompressing(false);
    setChange(removalFor(hasCover));
  };

  return { photoChange, isCompressing, pick, remove };
}
