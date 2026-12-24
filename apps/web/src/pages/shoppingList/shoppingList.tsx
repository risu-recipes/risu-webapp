import type { MergedLine } from "@risu/shared/shoppingMerge";
import type { FC } from "react";
import { ShoppingBasket } from "lucide-react";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { SegmentedControl } from "@/components/fields/segmentedControl/segmentedControl";
import { Content } from "@/components/layouts/content";
import { ShoppingLoading } from "@/components/loading/shoppingLoading";
import { ErrorState } from "@/components/states/errorState/errorState";
import { PageState } from "@/components/states/pageState/pageState";
import { useAuth } from "@/contexts/authContext";
import { useShoppingList } from "@/contexts/shoppingListContext";
import { useUnitSystem } from "@/hooks/useUnitSystem";
import { isValidMultiplier } from "@/utils/recipeUtils/ingredientAmount";
import { AddItemForm } from "./addItemForm/addItemForm";
import { CheckedSection } from "./checkedSection/checkedSection";
import { EditItemSheet } from "./editItemSheet/editItemSheet";
import { GroupSheet } from "./groupSheet/groupSheet";
import { ListMenu } from "./listMenu/listMenu";
import { ManualSection } from "./manualSection/manualSection";
import { MergedSection } from "./mergedSection/mergedSection";
import { ShoppingGroup } from "./shoppingGroup/shoppingGroup";
import { useListSheets } from "./useListSheets";
import { useMergedList } from "./useMergedList";
import { useShoppingMode } from "./useShoppingMode";
import { useUndoableRemoval } from "./useUndoableRemoval";
import { shoppingSections } from "./utils/shoppingSections";

export const ShoppingList: FC = () => {
  const { t } = useTranslation("shopping");
  const { isLoading: isAuthLoading } = useAuth();
  const state = useShoppingList();
  const { list, isError, retry } = state;
  const system = useUnitSystem();
  const { mode: chosenMode, setMode } = useShoppingMode();
  // Without recipes there is nothing to merge and no switch: the manual items keep their own group
  const hasRecipes = Boolean(list && list.recipes.length > 0);
  const mode = hasRecipes ? chosenMode : "recipes";
  const merged = useMergedList(list);
  const sheets = useListSheets(list);
  const { item, group } = sheets;
  const undoable = useUndoableRemoval(state.restore);
  const isLoading = isAuthLoading || state.isLoading;

  const sections = useMemo(() => shoppingSections(list, merged, mode), [list, merged, mode]);
  const isEmpty = !list || (list.recipes.length === 0 && list.manual.length === 0);

  const deleteItem = (line: MergedLine) => void undoable(state.removeItem(line.itemIds[0]), t("removed", { title: line.name }));

  if (isError && !list) return <ErrorState onRetry={retry} />;

  return (
    <Content pageFooter>
      <div className="flex items-center justify-between gap-3">
        <h1 className="page-title px-1">{list?.household ? t("householdTitle", { name: list.household.name }) : t("title")}</h1>
        {!isLoading && !isEmpty && <ListMenu onClear={() => void undoable(state.clearAll(), t("clearedAll"))} />}
      </div>

      {isLoading ? (
        <ShoppingLoading />
      ) : (
        <>
          <AddItemForm onAdd={state.addItem} />
          {hasRecipes && (
            <SegmentedControl
              label={t("mode.label")}
              value={mode}
              onChange={setMode}
              options={[
                { id: "recipes", label: t("mode.recipes") },
                { id: "merged", label: t("mode.merged") },
              ]}
            />
          )}
          {isEmpty && <PageState icon={ShoppingBasket} title={t("empty.title")}>{t("empty.description")}</PageState>}
          {sections.manual.length > 0 && (
            <ManualSection lines={sections.manual} onToggle={state.toggleItems} onEdit={sheets.openItem} />
          )}
          {sections.aisles.length > 0 && <MergedSection aisles={sections.aisles} system={system} onToggle={state.toggleItems} onEdit={sheets.openItem} />}
          <div className="md:columns-2 md:gap-4">
            {sections.recipes.map((recipe) => (
              <ShoppingGroup
                key={recipe.id}
                group={recipe}
                system={system}
                onToggle={state.toggleItems}
                onOptions={sheets.openGroup}
              />
            ))}
          </div>
          {sections.checked.length > 0 && (
            <CheckedSection
              rows={sections.checked}
              system={system}
              onToggle={state.toggleItems}
              onClear={() => void undoable(state.clearChecked(), t("cleared", { count: sections.checked.length }))}
            />
          )}
          {item && (
            <EditItemSheet
              item={{ name: item.name, amount: item.amount, unit: item.unit }}
              onSave={(change) => state.editItem(item.itemIds[0], change)}
              onRemove={() => deleteItem(item)}
              onClose={sheets.closeItem}
            />
          )}
          {group && (
            <GroupSheet
              group={group}
              isOpen={sheets.isGroupOpen}
              onOpenChange={sheets.setIsGroupOpen}
              onRemove={() => void undoable(state.removeRecipe(group.id), t("removed", { title: group.recipeTitle }))}
              onMultiplierChange={(multiplier) => {
                if (isValidMultiplier(multiplier)) void state.setServings(group.id, multiplier);
              }}
            />
          )}
        </>
      )}
    </Content>
  );
};
