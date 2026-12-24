import type { RecipeSummary } from "@risu/shared/recipe";
import type { FC } from "react";
import type { Selection } from "@/components/lists/selection/useSelection";
import { useOverlayState } from "@heroui/react";
import { maxBatchShopping } from "@risu/shared/recipeBatch";
import { Library, ShoppingCartPlus, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { ResponsiveDialog } from "@/components/dialogs/responsiveDialog/responsiveDialog";
import { SelectionBarButton } from "@/components/lists/selection/selectionBarButton";
import { CollectionsSheet } from "@/components/recipe/recipeBatch/collectionsSheet";
import { useBatchActions } from "@/components/recipe/recipeBatch/useBatchActions";

interface SelectedRecipesBarProps {
  selection: Selection<RecipeSummary>;
  /** The collection the recipes can be taken out of; only given to its owner */
  ownCollectionId?: string;
  /** Loads the collection again after a change */
  reload: () => void;
}

/** What can be done with the selected recipes of a collection, at the bottom of its page. */
export const SelectedRecipesBar: FC<SelectedRecipesBarProps> = ({ selection, ownCollectionId, reload }) => {
  const { t } = useTranslation("selection");
  const actions = useBatchActions(selection.end, reload);
  const sheet = useOverlayState();
  const ids = selection.selected.map((recipe) => recipe.id);
  const isDisabled = actions.isPending || ids.length === 0;
  return (
    <div role="group" aria-label={t("bar.label")} className="selection-bar">
      <SelectionBarButton icon={<Library />} label={t("bar.collections")} isDisabled={isDisabled} onPress={sheet.open} />
      <SelectionBarButton icon={<ShoppingCartPlus />} label={t("bar.shopping")} isDisabled={isDisabled || ids.length > maxBatchShopping} onPress={() => void actions.addToShoppingList(ids)} />
      {ownCollectionId && (
        <SelectionBarButton icon={<Trash2 />} label={t("bar.remove")} isDisabled={isDisabled} onPress={() => void actions.removeFromCollection(ownCollectionId, ids)} />
      )}
      <ResponsiveDialog title={t("bar.collections")} isOpen={sheet.isOpen} onOpenChange={sheet.setOpen}>
        <CollectionsSheet
          recipeIds={ids}
          isPending={actions.isPending}
          onCancel={sheet.close}
          onApply={(changes) => void actions.changeCollections(changes, ids.length).then((isDone) => isDone && sheet.close())}
        />
      </ResponsiveDialog>
    </div>
  );
};
