import type { CollectionListItem } from "@risu/shared/collection";
import type { FC } from "react";
import type { Selection } from "@/components/lists/selection/useSelection";
import { collectionVisibilities } from "@risu/shared/collection";
import { Eye, Trash2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ChoiceSheet } from "@/components/dialogs/choiceSheet/choiceSheet";
import { DeleteDialog } from "@/components/dialogs/deleteDialog/deleteDialog";
import { deletionText } from "@/components/lists/selection/deletionText";
import { SelectionBarButton } from "@/components/lists/selection/selectionBarButton";
import { collectionPartsOf } from "@/utils/collections/collectionList";
import { ownerName } from "@/utils/ownerName";
import { useCollectionsBatch } from "./useCollectionsBatch";

interface CollectionsBarProps {
  selection: Selection<CollectionListItem>;
  viewerId: string | undefined;
  /** Loads the list again after a change */
  reload: () => void;
}

const idsOf = (items: CollectionListItem[]) => items.map((item) => item.id);
const named = (items: CollectionListItem[]) => items.map(({ name, owner }) => ({ title: name, ownerName: ownerName(owner.id, owner.displayName) }));

/** What can be done with the selected collections, in the place of the tab bar on phones. */
export const CollectionsBar: FC<CollectionsBarProps> = ({ selection, viewerId, reload }) => {
  const { t } = useTranslation(["selection", "community", "common"]);
  const actions = useCollectionsBatch(selection.end, reload);
  const { all, own, saved, household } = collectionPartsOf(selection.selected, viewerId);
  const [opened, setOpened] = useState<"visibility" | "delete" | null>(null);
  const visibility = own.every((collection) => collection.visibility === own[0]!.visibility) ? own[0]?.visibility : undefined;
  return (
    <div role="group" aria-label={t("ofCollections.label")} className="selection-bar">
      <SelectionBarButton icon={<Eye />} label={t("ofCollections.visibility")} isDisabled={actions.isPending || own.length === 0} onPress={() => setOpened("visibility")} />
      <SelectionBarButton icon={<Trash2 />} label={t("ofCollections.delete.button")} isDisabled={actions.isPending || own.length + saved.length === 0} onPress={() => setOpened("delete")} />
      <ChoiceSheet
        isOpen={opened === "visibility"}
        onOpenChange={(open) => setOpened(open ? "visibility" : null)}
        title={t("community:collection.visibility")}
        description={own.length < all.length ? t("ofCollections.ownOnly", { count: own.length }) : undefined}
        options={collectionVisibilities.map((id) => ({ id, label: t(`common:visibility.${id}`), description: t(`community:collection.visibilityHint.${id}`) }))}
        value={visibility ?? null}
        onChange={(next) => void actions.changeVisibility(next, idsOf(own))}
      />
      <DeleteDialog
        isOpen={opened === "delete"}
        onClose={() => setOpened(null)}
        title={own.length > 0 ? t("ofCollections.delete.title", { count: own.length }) : t("ofCollections.delete.unsaveTitle", { count: saved.length })}
        confirmLabel={own.length > 0 ? undefined : t("delete.unsave")}
        description={deletionText({ own: named(own), saved: named(saved), household: named(household) }, (group, about) => t(`ofCollections.delete.${group}`, about))}
        onDelete={async () => {
          await actions.remove(idsOf(own), idsOf(saved));
        }}
      />
    </div>
  );
};
