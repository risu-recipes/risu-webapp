import type { FC, ReactNode } from "react";
import type { useRecipePicks } from "./recipePicker/useRecipePicks";
import type { useFind } from "./useFind";
import type { useFindParams } from "./useFindParams";
import type { usePicking } from "./usePicking";
import type { useFoodIndex } from "@/hooks/useFoodIndex";
import { useTranslation } from "react-i18next";
import { SegmentedControl } from "@/components/fields/segmentedControl/segmentedControl";
import { SubPage } from "@/components/layouts/subPage/subPage";
import { useCategories } from "@/hooks/useCategories";
import { withCategories } from "@/utils/recipeUtils/recipeCategories";
import { FindBar } from "./findBar";
import { IngredientPicker } from "./ingredientPicker/ingredientPicker";
import { PickCaption } from "./pickCaption";
import { RecipePicker } from "./recipePicker/recipePicker";
import { useButtonLabel } from "./useButtonLabel";

interface PickerScreenProps {
  address: Pick<ReturnType<typeof useFindParams>, "params" | "set" | "showResults">;
  /** How many of the picks are there; undefined while that is not known */
  pickedCount: number | undefined;
  recipePicks: ReturnType<typeof useRecipePicks>;
  onPick: ReturnType<typeof usePicking>;
  find: ReturnType<typeof useFind>;
  foodIndex: ReturnType<typeof useFoodIndex>;
  /** A new value loads the suggested foods again */
  refreshKey: number;
  menu: ReactNode;
}

/** Tapping the foods at home or the recipes one knows, with a button that counts what they find */
export const PickerScreen: FC<PickerScreenProps> = ({ address: { params, set, showResults }, pickedCount, recipePicks, onPick, find, foodIndex, refreshKey, menu }) => {
  const { t } = useTranslation("find");
  const categories = useCategories();
  const button = useButtonLabel(params.start, pickedCount, find);
  return (
    <SubPage
      title={t("title")}
      headerEnd={menu}
      pageFooter={false}
      footer={(
        <FindBar
          caption={<PickCaption start={params.start} count={pickedCount} />}
          {...button}
          onShow={() => showResults(find.offer?.from && { from: find.offer.from })}
        />
      )}
    >
      <div className="flex flex-col gap-3.5">
        <SegmentedControl
          label={t("start.label")}
          options={[{ id: "foods", label: t("start.foods") }, { id: "recipes", label: t("start.recipes") }]}
          value={params.start}
          onChange={(start) => set({ start })}
        />
        {params.start === "foods" ? (
          <IngredientPicker foods={foodIndex.foods} error={foodIndex.error} onRetry={foodIndex.retry} picked={params.foods} onPick={(update) => onPick("foods", update)} refreshKey={refreshKey} />
        ) : (
          <RecipePicker
            picked={params.recipes}
            onPick={(update) => onPick("recipes", update)}
            seen={recipePicks.seen.map(withCategories(categories))}
            first={recipePicks.first}
            isChecked={recipePicks.isChecked}
            search={params.search}
            onSearch={(search) => set({ search })}
          />
        )}
      </div>
    </SubPage>
  );
};
