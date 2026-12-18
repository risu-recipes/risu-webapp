import type { Label } from "@risu/shared/label";
import type { FC } from "react";
import { ToggleButton, ToggleButtonGroup } from "@heroui/react";
import { labelVisual } from "../../utils/recipeUtils/labelVisual";
import { sortLabels } from "../../utils/recipeUtils/sortLabels";

interface LabelOptionsProps {
  title: string;
  isDisabled?: boolean;
  labels: Label[];
  value: string[];
  onChange: (ids: string[]) => void;
}

/** The labels as chips; any number can be on, none means no filtering by label. */
export const LabelOptions: FC<LabelOptionsProps> = ({ title, labels, value, isDisabled, onChange }) => (
  <div className="flex flex-col gap-2">
    <p className="section-label">{title}</p>
    <ToggleButtonGroup
      isDetached
      aria-label={title}
      selectionMode="multiple"
      isDisabled={isDisabled}
      className="flex-wrap justify-start"
      selectedKeys={value}
      onSelectionChange={(keys) => onChange([...keys].map(String))}
    >
      {sortLabels(labels).map((label) => {
        const visual = labelVisual(label.icon);
        return (
          <ToggleButton key={label.id} id={label.id}>
            <visual.icon />
            {label.text}
          </ToggleButton>
        );
      })}
    </ToggleButtonGroup>
  </div>
);
