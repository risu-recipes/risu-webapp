import type { FC } from "react";
import type { SelectionParts } from "../selectionParts";
import type { useBatchActions } from "@/components/recipe/recipeBatch/useBatchActions";
import type { RecipeOverview } from "@/models/recipe";
import { recipeVisibilities } from "@risu/shared/recipe";
import { maxBatchShopping } from "@risu/shared/recipeBatch";
import { Ellipsis, Eye, FileJson, ShoppingCartPlus, Trash2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ChoiceSheet } from "@/components/dialogs/choiceSheet/choiceSheet";
import { DeleteDialog } from "@/components/dialogs/deleteDialog/deleteDialog";
import { MenuSheet } from "@/components/dialogs/menuSheet/menuSheet";
import { deletionText } from "@/components/lists/selection/deletionText";
import { SelectionBarButton } from "@/components/lists/selection/selectionBarButton";
import { idsOf } from "../selectionParts";

interface MoreMenuProps {
  parts: SelectionParts;
  actions: ReturnType<typeof useBatchActions>;
}

const named = (recipes: RecipeOverview[]) => recipes.map(({ title, owner }) => ({ title, ownerName: owner.displayName }));

/** The last button of the bar: the shopping list, who can see the recipes, the export and deleting them. */
export const MoreMenu: FC<MoreMenuProps> = ({ parts, actions }) => {
  const { t } = useTranslation(["selection", "recipe", "common"]);
  const { all, own, saved, household } = parts;
  const [opened, setOpened] = useState<"visibility" | "delete" | null>(null);
  const close = () => setOpened(null);
  const isTooManyToBuy = all.length > maxBatchShopping;
  const visibility = own.every((recipe) => recipe.visibility === own[0]!.visibility) ? own[0]?.visibility : undefined;
  return (
    <>
      <MenuSheet
        label={t("bar.more")}
        trigger={(open) => <SelectionBarButton icon={<Ellipsis />} label={t("bar.more")} isDisabled={all.length === 0} isPending={actions.isPending} onPress={open} />}
        items={[
          {
            id: "shopping",
            title: t("more.shopping"),
            description: isTooManyToBuy ? t("more.shoppingLimit", { max: maxBatchShopping }) : undefined,
            icon: <ShoppingCartPlus />,
            isDisabled: isTooManyToBuy,
            onPress: () => void actions.addToShoppingList(idsOf(all)),
          },
          { id: "visibility", title: t("more.visibility"), icon: <Eye />, isDisabled: own.length === 0, opensMore: true, onPress: () => setOpened("visibility") },
          { id: "export", title: t("more.export"), icon: <FileJson />, onPress: () => void actions.exportJson(idsOf(all)) },
          { id: "delete", title: t("more.delete"), icon: <Trash2 />, isDanger: true, isDisabled: own.length + saved.length === 0, onPress: () => setOpened("delete") },
        ]}
      />
      <ChoiceSheet
        isOpen={opened === "visibility"}
        onOpenChange={(open) => setOpened(open ? "visibility" : null)}
        title={t("recipe:actions.visibility")}
        description={own.length < all.length ? t("ownOnly", { count: own.length }) : undefined}
        options={recipeVisibilities.map((id) => ({ id, label: t(`common:visibility.${id}`), description: t(`recipe:actions.visibilityHint.${id}`) }))}
        value={visibility ?? null}
        onChange={(next) => void actions.changeVisibility(next, idsOf(own))}
      />
      <DeleteDialog
        isOpen={opened === "delete"}
        onClose={close}
        title={own.length > 0 ? t("delete.title", { count: own.length }) : t("delete.unsaveTitle", { count: saved.length })}
        confirmLabel={own.length > 0 ? undefined : t("delete.unsave")}
        description={deletionText({ own: named(own), saved: named(saved), household: named(household) }, (group, about) => t(`delete.${group}`, about))}
        onDelete={async () => {
          await actions.remove(idsOf(own), idsOf(saved));
        }}
      />
    </>
  );
};
