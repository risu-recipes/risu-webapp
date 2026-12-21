import type { FC, ReactNode } from "react";
import type { Ingredient, Step, StepCategory } from "../../../models/recipe";
import type { StepPictureControls } from "./stepPicture";
import { useTranslation } from "react-i18next";
import { SortableList } from "../../../components/sortableList/sortableList";
import { generateId } from "../../../utils/idUtils";
import { moveAt, moveTo, removeAt, replaceAt } from "../../../utils/listOps";
import { EditorGroup } from "../editorGroup/editorGroup";
import { handleRowEnter } from "../utils/editorInput";
import { StepRow } from "./stepRow";

interface StepGroupProps {
  group: StepCategory;
  /** The drag handle that moves the group */
  handle: ReactNode;
  index: number;
  count: number;
  /** Flat index of the group's first step */
  offset: number;
  /** The recipe's language, for reading the times in the steps */
  language: string;
  ingredients: Ingredient[];
  pictures: StepPictureControls;
  onChange: (group: StepCategory) => void;
  onMove: (up: boolean) => void;
  onRemove: () => void;
}

export const newStep = (): Step => ({ id: generateId(), text: "", ingredientRefs: [] });

export const StepGroup: FC<StepGroupProps> = ({
  group,
  handle,
  index,
  count,
  offset,
  language,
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
      handle={handle}
      onNameChange={(name) => onChange({ ...group, name })}
      index={index}
      count={count}
      onMove={onMove}
      onRemove={onRemove}
      addLabel={t("steps.add")}
      onAdd={addStep}
    >
      <SortableList
        items={steps}
        getId={(step, i) => step.id || `row-${i}`}
        getName={(_step, i) => t("steps.stepNumber", { number: offset + i + 1 })}
        onReorder={(from, to) => setSteps(moveTo(steps, from, to))}
        className="flex flex-col gap-2"
        renderItem={(step, i, rowHandle) => (
          <StepRow
            step={step}
            handle={rowHandle}
            index={i}
            count={steps.length}
            number={offset + i + 1}
            language={language}
            ingredients={ingredients}
            pictures={pictures}
            onChange={(next) => setSteps(replaceAt(steps, i, next))}
            onMove={(up) => setSteps(moveAt(steps, i, up))}
            onRemove={() => setSteps(removeAt(steps, i))}
            onEnter={(e) => handleRowEnter(e, i === steps.length - 1, addStep)}
          />
        )}
      />
    </EditorGroup>
  );
};
