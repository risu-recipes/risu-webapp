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
  isOneLine?: boolean;
}

/** None on means no label filter */
export const LabelOptions: FC<LabelOptionsProps> = ({ title, labels, value, isDisabled, onChange, isOneLine }) => (
  <ChipGroup
    heading="section"
    label={title}
    layout={isOneLine ? "scroll" : "wrap"}
    isDisabled={isDisabled}
    options={sortLabels(labels).map((label) => {
      const visual = labelVisual(label.icon);
      return { id: label.id, label: label.text, icon: <visual.icon aria-hidden />, chipProps: tintChipProps(label.color) };
    })}
    value={value}
    onChange={onChange}
  />
);
