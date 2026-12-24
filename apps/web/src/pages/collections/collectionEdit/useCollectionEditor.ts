import type { Collection } from "@risu/shared/collection";
import type { CollectionDraft } from "./collectionDraft";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { deleteCollectionCover, putCollectionCover, putCollectionCoverPosition, updateCollection } from "@/api/collections";
import { useBack } from "@/hooks/useBack";
import { useLeaveGuard } from "@/hooks/useLeaveGuard";
import { usePhotoEditor } from "@/hooks/usePhotoEditor";
import { useToastAction } from "@/hooks/useToastAction";
import { useUnsavedChanges } from "@/hooks/useUnsavedChanges";
import { hasCoverChange, saveCover } from "@/utils/photos/photoEditor";
import { draftOf, patchOf } from "./collectionDraft";

/**
 * The changes to a collection until they are saved together. `collection` is read once: a change made elsewhere
 * meanwhile does not touch the draft, and saving sends only what was changed here, so it is not undone either.
 */
export function useCollectionEditor(collection: Collection) {
  const { t } = useTranslation("community");
  const [saved, setSaved] = useState(collection);
  const [draft, setDraft] = useState(() => draftOf(collection));
  const picture = usePhotoEditor(saved);
  const { isPending, run } = useToastAction();
  const patch = patchOf(saved, draft);
  const hasPatch = Object.keys(patch).length > 0;
  const isDirty = hasPatch || hasCoverChange(picture);
  useUnsavedChanges(isDirty);
  const leaveGuard = useLeaveGuard(isDirty);
  const leave = useBack(`/collections/${collection.id}`);
  // Left by the browser's back button while saving, the save must not go back once more
  const isOpenRef = useRef(false);
  useEffect(() => {
    isOpenRef.current = true;
    return () => {
      isOpenRef.current = false;
    };
  }, []);

  const save = async () => {
    if (picture.isCompressing) return;
    const isDone = await run(async () => {
      if (hasPatch) {
        // When only the picture fails, the next try sends just that. The answer may hold changes made elsewhere, so the
        // draft goes on from it as well
        const answer = await updateCollection(collection.id, patch);
        setSaved(answer);
        setDraft(draftOf(answer));
      }
      const { id } = collection;
      await saveCover({ put: (image) => putCollectionCover(id, image), remove: () => deleteCollectionCover(id), setPosition: (position) => putCollectionCoverPosition(id, position) }, picture);
    }, { failure: t("collection.failed") });
    if (!isDone || !isOpenRef.current) return;
    leaveGuard.allowLeaving();
    leave();
  };

  return {
    draft,
    update: (changes: Partial<CollectionDraft>) => setDraft((current) => ({ ...current, ...changes })),
    saved,
    picture,
    isSaving: isPending,
    leaveGuard,
    /** Waits for a save that is running */
    leave: () => {
      if (!isPending) leave();
    },
    save,
  };
}
