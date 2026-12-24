import type { Label } from "@risu/shared/label";
import type { FC } from "react";
import { ChipGroup } from "@/components/fields/chipGroup/chipGroup";
import { labelVisual } from "@/utils/recipeUtils/labelVisual";
import { sortLabels } from "@/utils/recipeUtils/sortLabels";
import { tintChipProps } from "@/utils/recipeUtils/tintChip";

interface LabelOptionsProps {
  title: string;
  isDisabled?: boolean;
  labels: Label[];
  value: string[];
  onChange: (ids: string[]) => void;
  /** Quick toggles without a heading (the recipe's actions sheet): the title only names them, and selected chips take the accent */
  isQuick?: boolean;
}

/** The labels as chips; any number can be on, none means no filtering by label. */
export const LabelOptions: FC<LabelOptionsProps> = ({ title, labels, value, isDisabled, onChange, isQuick }) => (
  <ChipGroup
    heading="section"
    label={title}
    isLabelHidden={isQuick}
    isDisabled={isDisabled}
    options={sortLabels(labels).map((label) => {
      const visual = labelVisual(label.icon);
      return { id: label.id, label: label.text, icon: <visual.icon aria-hidden />, chipProps: { ...tintChipProps(label.color), ...(isQuick && { "data-accent": "" }) } };
    })}
    value={value}
    onChange={onChange}
  />
);
