import type { FC } from "react";
import { buttonVariants, EmptyState, Skeleton } from "@heroui/react";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { ErrorState } from "../../components/errorState/errorState";
import { Content } from "../../components/layouts/content";
import { SegmentedControl } from "../../components/segmentedControl/segmentedControl";
import { useAuth } from "../../contexts/authContext";
import { useShoppingList } from "../../contexts/shoppingListContext";
import { useUnitSystem } from "../../hooks/useUnitSystem";
import { isValidMultiplier } from "../../utils/recipeUtils/ingredientAmount";
import { AddItemForm } from "./addItemForm/addItemForm";
import { CheckedSection } from "./checkedSection/checkedSection";
import { ManualSection } from "./manualSection/manualSection";
import { MergedSection } from "./mergedSection/mergedSection";
import { ShoppingGroup } from "./shoppingGroup/shoppingGroup";
import { useShoppingMode } from "./useShoppingMode";
import { useUndoableRemoval } from "./useUndoableRemoval";
import { shoppingSections } from "./utils/shoppingSections";

export const ShoppingList: FC = () => {
  const { t } = useTranslation(["shopping", "common"]);
  const { user, isLoading: isAuthLoading } = useAuth();
  const state = useShoppingList();
  const { list, merged, isError, retry } = state;
  const system = useUnitSystem();
  const { mode, setMode } = useShoppingMode();
  const undoable = useUndoableRemoval(state.restore);
  const isLoading = isAuthLoading || state.isLoading;

  const sections = useMemo(() => shoppingSections(list, merged, mode), [list, merged, mode]);
  const isEmpty = !list || (list.recipes.length === 0 && list.manual.length === 0);

  const handleMultiplierChange = (groupId: string, multiplier: number) => {
    if (isValidMultiplier(multiplier)) void state.setServings(groupId, multiplier);
  };

  if (isError && !list) return <ErrorState onRetry={retry} />;

  return (
    <Content>
      <h1 className="page-title px-1">{list?.household ? t("householdTitle", { name: list.household.name }) : t("title")}</h1>

      {isLoading ? (
        <div className="grid gap-3 md:grid-cols-2 md:gap-4">
          <Skeleton className="h-44 w-full" />
          <Skeleton className="h-44 w-full" />
        </div>
      ) : !user ? (
        <div className="flex flex-col items-start gap-3">
          <p className="hint">{t("logInHint")}</p>
          <Link to="/login" className={buttonVariants({ variant: "primary" })}>
            {t("common:actions.logIn")}
          </Link>
        </div>
      ) : (
        <>
          <AddItemForm onAdd={state.addItem} />
          {list && list.recipes.length > 0 && (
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
          {isEmpty && <EmptyState>{t("empty")}</EmptyState>}
          {sections.manual.length > 0 && (
            <ManualSection
              lines={sections.manual}
              onToggle={(ids, checked) => void state.toggleItems(ids, checked)}
              onDelete={(line) => void undoable(state.removeItem(line.itemIds[0]), t("removed", { title: line.name }))}
            />
          )}
          {sections.lines.length > 0 && <MergedSection lines={sections.lines} system={system} onToggle={(ids, checked) => void state.toggleItems(ids, checked)} />}
          <div className="md:columns-2 md:gap-4">
            {sections.recipes.map((group) => (
              <ShoppingGroup
                key={group.id}
                group={group}
                system={system}
                onToggle={(itemId, checked) => void state.toggleItems([itemId], checked)}
                onRemove={(removing) => void undoable(state.removeRecipe(removing.id), t("removed", { title: removing.recipeTitle }))}
                onMultiplierChange={handleMultiplierChange}
              />
            ))}
          </div>
          {sections.checked.length > 0 && (
            <CheckedSection
              rows={sections.checked}
              system={system}
              onToggle={(ids, checked) => void state.toggleItems(ids, checked)}
              onClear={() => void undoable(state.clearChecked(), t("cleared", { count: sections.checked.length }))}
            />
          )}
        </>
      )}
    </Content>
  );
};
