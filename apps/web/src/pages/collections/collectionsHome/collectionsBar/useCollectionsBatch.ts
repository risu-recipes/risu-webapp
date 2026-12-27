import type { CollectionVisibility } from "@risu/shared/collection";
import { useTranslation } from "react-i18next";
import { changeCollectionsVisibility, deleteCollections } from "@/api/collections";
import { useBatchRun } from "@/components/lists/selection/useBatchRun";

/** One request each; see `useBatchRun` */
export function useCollectionsBatch(onDone: () => void, reload: () => void) {
  const { t } = useTranslation("selection");
  const { isPending, act } = useBatchRun(onDone, reload);
  return {
    isPending,
    changeVisibility: (visibility: CollectionVisibility, collectionIds: string[]) =>
      act(t("ofCollections.done.visibility", { count: collectionIds.length }), async () => {
        const { before } = await changeCollectionsVisibility([{ visibility, collectionIds }]);
        return before.length > 0 ? () => changeCollectionsVisibility(before) : undefined;
      }),
    /** No undo: deleted collections are gone for good */
    remove: (ownIds: string[], savedIds: string[]) =>
      act(ownIds.length > 0 ? t("ofCollections.done.deleted", { count: ownIds.length }) : t("ofCollections.done.unsaved", { count: savedIds.length }), async () => {
        await deleteCollections([...ownIds, ...savedIds]);
        return undefined;
      }),
  };
}
