import type { Label } from "@risu/shared/label";
import type { FC } from "react";
import { labelVisual } from "../../utils/recipeUtils/labelVisual";
import { sortLabels } from "../../utils/recipeUtils/sortLabels";
import { ChipGroup } from "../chipGroup/chipGroup";

interface LabelOptionsProps {
  title: string;
  isDisabled?: boolean;
  labels: Label[];
  value: string[];
  onChange: (ids: string[]) => void;
}

/** The labels as chips; any number can be on, none means no filtering by label. */
export const LabelOptions: FC<LabelOptionsProps> = ({ title, labels, value, isDisabled, onChange }) => (
  <ChipGroup
    heading="section"
    label={title}
    isDisabled={isDisabled}
    options={sortLabels(labels).map((label) => {
      const visual = labelVisual(label.icon);
      return { id: label.id, label: label.text, icon: <visual.icon /> };
    })}
    value={value}
    onChange={onChange}
  />
);
