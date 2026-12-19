import type { FC } from "react";
import type { Ingredient, Step, StepCategory } from "../../../models/recipe";
import type { StepPictureControls } from "./stepPicture";
import { useTranslation } from "react-i18next";
import { generateId } from "../../../utils/idUtils";
import { moveAt, removeAt, replaceAt } from "../../../utils/listOps";
import { EditorGroup } from "../editorGroup/editorGroup";
import { handleRowEnter } from "../utils/editorInput";
import { StepRow } from "./stepRow";

interface StepGroupProps {
  group: StepCategory;
  index: number;
  count: number;
  /** Flat index of the group's first step */
  offset: number;
  ingredients: Ingredient[];
  pictures: StepPictureControls;
  onChange: (group: StepCategory) => void;
  onMove: (up: boolean) => void;
  onRemove: () => void;
}

export const newStep = (): Step => ({ id: generateId(), text: "", ingredientRefs: [] });

export const StepGroup: FC<StepGroupProps> = ({
  group,
  index,
  count,
  offset,
  ingredients,
  pictures,
  onChange,
  onMove,
  onRemove,
}) => {
  const { t } = useTranslation("editor");
  const { steps } = group;
  const setSteps = (next: Step[]) => onChange({ ...group, steps: next });
  const addStep = () => setSteps([...steps, newStep()]);

  return (
    <EditorGroup
      name={group.name}
      onNameChange={(name) => onChange({ ...group, name })}
      index={index}
      count={count}
      onMove={onMove}
      onRemove={onRemove}
      addLabel={t("steps.add")}
      onAdd={addStep}
    >
      {steps.map((step, i) => (
        <StepRow
          key={step.id || i}
          step={step}
          index={i}
          count={steps.length}
          number={offset + i + 1}
          ingredients={ingredients}
          pictures={pictures}
          onChange={(next) => setSteps(replaceAt(steps, i, next))}
          onMove={(up) => setSteps(moveAt(steps, i, up))}
          onRemove={() => setSteps(removeAt(steps, i))}
          onEnter={(e) => handleRowEnter(e, i === steps.length - 1, addStep)}
        />
      ))}
    </EditorGroup>
  );
};
