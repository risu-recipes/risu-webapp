import type { FC } from "react";
import type { Selection } from "@/components/lists/selection/useSelection";
import type { RecipeOverview } from "@/models/recipe";
import { Library, Shapes, Tag } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ResponsiveDialog } from "@/components/dialogs/responsiveDialog/responsiveDialog";
import { SelectionBarButton } from "@/components/lists/selection/selectionBarButton";
import { CollectionsSheet } from "@/components/recipe/recipeBatch/collectionsSheet";
import { useBatchActions } from "@/components/recipe/recipeBatch/useBatchActions";
import { MoreMenu } from "./more/moreMenu";
import { idsOf, partsOf } from "./selectionParts";
import { CategoriesSheet } from "./sheets/categoriesSheet";
import { LabelsSheet } from "./sheets/labelsSheet";

interface SelectionBarProps {
  selection: Selection<RecipeOverview>;
  viewerId: string | undefined;
  /** Loads the list again after a change */
  reload: () => void;
}

type Sheet = "collections" | "categories" | "labels";

/** What can be done with the selected recipes, in the place of the tab bar on phones: each button opens a sheet. */
export const SelectionBar: FC<SelectionBarProps> = ({ selection, viewerId, reload }) => {
  const { t } = useTranslation("selection");
  const actions = useBatchActions(selection.end, reload);
  const parts = partsOf(selection.selected, viewerId);
  const { all, own, labelable } = parts;
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const close = () => setSheet(null);
  const sheetProps = (name: Sheet) => ({ title: t(`bar.${name}`), isOpen: sheet === name, onOpenChange: (open: boolean) => setSheet(open ? name : null) });
  /** The sheet stays open when it failed, so nothing has to be chosen again */
  const closeWhenDone = (done: Promise<boolean>) => void done.then((isDone) => isDone && close());

  return (
    <div role="group" aria-label={t("bar.label")} className="selection-bar">
      <SelectionBarButton icon={<Library />} label={t("bar.collections")} isDisabled={actions.isPending || all.length === 0} onPress={() => setSheet("collections")} />
      <SelectionBarButton icon={<Shapes />} label={t("bar.categories")} isDisabled={actions.isPending || own.length === 0} onPress={() => setSheet("categories")} />
      <SelectionBarButton icon={<Tag />} label={t("bar.labels")} isDisabled={actions.isPending || labelable.length === 0} onPress={() => setSheet("labels")} />
      <MoreMenu parts={parts} actions={actions} />
      <ResponsiveDialog {...sheetProps("collections")}>
        <CollectionsSheet recipeIds={idsOf(all)} isPending={actions.isPending} onCancel={close} onApply={(changes) => closeWhenDone(actions.changeCollections(changes, all.length))} />
      </ResponsiveDialog>
      <ResponsiveDialog {...sheetProps("categories")} description={own.length < all.length ? t("ownOnly", { count: own.length }) : undefined}>
        <CategoriesSheet recipes={own} isPending={actions.isPending} onCancel={close} onApply={(changes) => closeWhenDone(actions.changeCategories(changes, own.length))} />
      </ResponsiveDialog>
      <ResponsiveDialog {...sheetProps("labels")} description={labelable.length < all.length ? t("someOnly", { count: labelable.length, total: all.length }) : undefined}>
        <LabelsSheet recipes={labelable} isPending={actions.isPending} onCancel={close} onApply={(changes) => closeWhenDone(actions.changeLabels(changes, labelable.length))} />
      </ResponsiveDialog>
    </div>
  );
};
