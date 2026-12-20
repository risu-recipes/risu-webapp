import type { Label } from "@risu/shared/label";
import type { FC } from "react";
import type { SortConfig } from "../../../../utils/recipeUtils/sortUtils";
import type {
  DifficultyFilter,
  RecipeFilterData,
  TimeFilter,
  VisibilityFilter,
} from "../recipeFilterUrlUtils";
import { Button } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { ChipGroup } from "../../../../components/chipGroup/chipGroup";
import { LabelOptions } from "../../../../components/labelOptions/labelOptions";
import { ResponsiveDialog } from "../../../../components/responsiveDialog/responsiveDialog";
import { DIFFICULTY_FILTERS, VISIBILITY_FILTERS } from "../recipeFilterUrlUtils";
import { findSortPreset, SORT_PRESETS } from "../sortPresets";

interface FilterSheetProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  filter: RecipeFilterData;
  setFilter: (filter: RecipeFilterData) => void;
  sort: SortConfig;
  setSort: (sort: SortConfig) => void;
  onReset: () => void;
  resultCount: number;
  /** The labels the viewer can filter by; none for visitors, who cannot set any. */
  labels: Label[];
  /** Visitors only see public recipes, so there is nothing to choose. */
  showVisibility: boolean;
}

/** The time options, maximum total time in minutes; labels are read when shown. */
const TIME_OPTIONS = [
  { id: "any", labelKey: "filterSheet.any" },
  { id: "30", labelKey: "filterSheet.under30Min" },
  { id: "60", labelKey: "filterSheet.under1Hour" },
] as const satisfies { id: TimeFilter; labelKey: string }[];

export const FilterSheet: FC<FilterSheetProps> = ({
  isOpen,
  onOpenChange,
  filter,
  setFilter,
  sort,
  setSort,
  onReset,
  resultCount,
  labels,
  showVisibility,
}) => {
  const { t } = useTranslation(["home", "common"]);
  const any = t("filterSheet.any");
  const timeOptions = TIME_OPTIONS.map(({ id, labelKey }) => ({ id, label: t(labelKey) }));
  const difficultyOptions = DIFFICULTY_FILTERS.map((id) => ({
    id,
    label: id === "any" ? any : t(`common:difficulty.${id}`),
  }));
  const visibilityOptions = VISIBILITY_FILTERS.map((id) => ({
    id,
    label: id === "any" ? any : t(`common:visibility.${id}`),
  }));
  const sortOptions = SORT_PRESETS.map(({ id, label }) => ({ id, label }));

  return (
    <ResponsiveDialog
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      title={t("filterSheet.title")}
      headerEnd={(
        <Button variant="ghost" onPress={onReset}>
          {t("filterSheet.reset")}
        </Button>
      )}
    >
      <ResponsiveDialog.Body className="flex flex-col gap-5">
        <ChipGroup
          heading="section"
          selectionMode="single"
          layout="segmented"
          label={t("filterSheet.sortBy")}
          options={sortOptions}
          value={findSortPreset(sort)?.id ?? ""}
          onChange={(id) => {
            const preset = SORT_PRESETS.find((p) => p.id === id);
            if (preset) setSort(preset.sort);
          }}
        />
        <ChipGroup
          heading="section"
          selectionMode="single"
          label={t("filterSheet.totalTime")}
          options={timeOptions}
          value={filter.time}
          onChange={(id) => setFilter({ ...filter, time: id as TimeFilter })}
        />
        <ChipGroup
          heading="section"
          selectionMode="single"
          label={t("filterSheet.difficulty")}
          options={difficultyOptions}
          value={filter.difficulty}
          onChange={(id) =>
            setFilter({ ...filter, difficulty: id as DifficultyFilter })}
        />
        {labels.length > 0 && (
          <LabelOptions
            title={t("filterSheet.labels")}
            labels={labels}
            value={filter.labels}
            onChange={(ids) => setFilter({ ...filter, labels: ids })}
          />
        )}
        {showVisibility && (
          <ChipGroup
            heading="section"
            selectionMode="single"
            label={t("filterSheet.visibility")}
            options={visibilityOptions}
            value={filter.visibility}
            onChange={(id) =>
              setFilter({ ...filter, visibility: id as VisibilityFilter })}
          />
        )}
      </ResponsiveDialog.Body>
      <ResponsiveDialog.Footer>
        <Button
          fullWidth
          variant="primary"
          onPress={() => onOpenChange(false)}
        >
          {t("filterSheet.showResults", { count: resultCount })}
        </Button>
      </ResponsiveDialog.Footer>
    </ResponsiveDialog>
  );
};
