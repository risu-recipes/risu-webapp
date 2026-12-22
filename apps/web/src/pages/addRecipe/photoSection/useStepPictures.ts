import type { PhotoChange } from "../utils/photoEditor";
import type { StepPictureChanges } from "../utils/stepPictures";
import { toast } from "@heroui/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { i18n } from "../../../i18n/i18n";
import { errorMessage } from "../../../utils/errorMessage";
import { compressRecipePhoto } from "../../../utils/imageUtils/compressImage";
import { removalFor } from "../utils/photoEditor";

export interface StepPictureEditor {
  /** Pending changes by step id, applied on save. */
  changes: StepPictureChanges;
  /** A picked picture is still being compressed. */
  isCompressing: boolean;
  pick: (stepId: string, file: File) => Promise<void>;
  /** `hasStored`: the saved recipe has a picture for the step, so saving must delete it. */
  remove: (stepId: string, hasStored: boolean) => void;
}

/** The step picture state of the recipe editor; like the cover, only the latest pick of a step applies. */
export function useStepPictures(): StepPictureEditor {
  const [changes, setChanges] = useState<StepPictureChanges>({});
  const [compressing, setCompressing] = useState(0);
  const changesRef = useRef<StepPictureChanges>({});
  const requestsRef = useRef(new Map<string, number>());

  useEffect(() => {
    const requests = requestsRef.current;
    return () => {
      requests.clear();
      for (const change of Object.values(changesRef.current)) {
        if (change !== "remove") URL.revokeObjectURL(change.previewUrl);
      }
    };
  }, []);

  const setChange = useCallback((stepId: string, next: PhotoChange | undefined) => {
    const previous = changesRef.current[stepId];
    if (previous && previous !== "remove") URL.revokeObjectURL(previous.previewUrl);
    const { [stepId]: _old, ...rest } = changesRef.current;
    changesRef.current = next ? { ...rest, [stepId]: next } : rest;
    setChanges(changesRef.current);
  }, []);

  // Stable, so the step rows that get them can skip rendering
  const pick = useCallback(async (stepId: string, file: File) => {
    const request = startRequest(requestsRef.current, stepId);
    const isLatest = () => requestsRef.current.get(stepId) === request;
    setCompressing((count) => count + 1);
    try {
      const picture = await compressRecipePhoto(file);
      if (isLatest()) setChange(stepId, { set: picture, previewUrl: URL.createObjectURL(picture) });
    } catch (error) {
      if (isLatest()) toast.danger(errorMessage(error, i18n.t("editor:photo.errors.processFailed")));
    } finally {
      setCompressing((count) => count - 1);
    }
  }, [setChange]);

  const remove = useCallback((stepId: string, hasStored: boolean) => {
    // Drops a pick that is still compressing
    startRequest(requestsRef.current, stepId);
    setChange(stepId, removalFor(hasStored));
  }, [setChange]);

  return { changes, isCompressing: compressing > 0, pick, remove };
}

/** Starts a new pick or removal of the step's picture; an older pick that is still compressing then no longer applies */
function startRequest(requests: Map<string, number>, stepId: string): number {
  const request = (requests.get(stepId) ?? 0) + 1;
  requests.set(stepId, request);
  return request;
}
