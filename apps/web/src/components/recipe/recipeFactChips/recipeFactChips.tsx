import type { FC } from "react";
import type { DifficultyFilter, RecipeFactFilter, TimeFilter } from "@/utils/recipeUtils/recipeFactFilter";
import { useTranslation } from "react-i18next";
import { ChipGroup } from "@/components/fields/chipGroup/chipGroup";
import { DIFFICULTY_FILTERS, TIME_FILTERS } from "@/utils/recipeUtils/recipeFactFilter";

interface RecipeFactChipsProps {
  value: RecipeFactFilter;
  onChange: (patch: Partial<RecipeFactFilter>) => void;
}

/** The texts of the time options (maximum total time in minutes) */
const TIME_LABELS = {
  any: "recipeSheetFilter.anyTime",
  30: "recipeSheetFilter.under30Min",
  60: "recipeSheetFilter.under1Hour",
} as const satisfies Record<TimeFilter, string>;

/** The total time and difficulty sections of a filter sheet. */
export const RecipeFactChips: FC<RecipeFactChipsProps> = ({ value, onChange }) => {
  const { t } = useTranslation("common");
  return (
    <>
      <ChipGroup
        heading="section"
        selectionMode="single"
        label={t("recipeSheetFilter.totalTime")}
        options={TIME_FILTERS.map((id) => ({ id, label: t(TIME_LABELS[id]) }))}
        value={value.time}
        onChange={(id) => onChange({ time: id as TimeFilter })}
      />
      <ChipGroup
        heading="section"
        selectionMode="single"
        label={t("recipeSheetFilter.difficulty")}
        options={DIFFICULTY_FILTERS.map((id) => ({ id, label: id === "any" ? t("recipeSheetFilter.anyDifficulty") : t(`difficulty.${id}`) }))}
        value={value.difficulty}
        onChange={(id) => onChange({ difficulty: id as DifficultyFilter })}
      />
    </>
  );
};
