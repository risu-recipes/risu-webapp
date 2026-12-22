import type { ReactNode } from "react";
import type { Step, StepCategory } from "../../../models/recipe";
import type { ListChange, ListEditing } from "../utils/useListEditing";
import type { StepPictureControls } from "./stepPicture";
import { memo, useCallback } from "react";
import { useTranslation } from "react-i18next";
import { SortableList } from "../../../components/sortableList/sortableList";
import { generateId } from "../../../utils/idUtils";
import { EditorGroup } from "../editorGroup/editorGroup";
import { useListEditing } from "../utils/useListEditing";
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
  pictures: StepPictureControls;
  /** The groups' handlers, the same for every group */
  handlers: Pick<ListEditing<StepCategory>, "update" | "move" | "remove">;
}

export const newStep = (): Step => ({ id: generateId(), text: "", ingredientRefs: [] });

export const StepGroup = memo(({
  group,
  handle,
  index,
  count,
  offset,
  language,
  pictures,
  handlers: { update, move, remove },
}: StepGroupProps) => {
  const { t } = useTranslation("editor");
  const { steps } = group;
  const setSteps: ListChange<Step> = useCallback((change) =>
    update(index, (current) => ({ ...current, steps: change(current.steps) })), [update, index]);
  const rows = useListEditing(setSteps, newStep, steps.length);

  return (
    <EditorGroup
      name={group.name}
      handle={handle}
      onNameChange={(name) => update(index, (current) => ({ ...current, name }))}
      index={index}
      count={count}
      onMove={(up) => move(index, up)}
      onRemove={() => remove(index)}
      addLabel={t("steps.add")}
      onAdd={rows.add}
    >
      <SortableList
        items={steps}
        getId={(step, i) => step.id || `row-${i}`}
        getName={(_step, i) => t("steps.stepNumber", { number: offset + i + 1 })}
        onReorder={rows.reorder}
        className="flex flex-col gap-2"
        renderItem={(step, i, rowHandle) => (
          <StepRow
            step={step}
            handle={rowHandle}
            index={i}
            count={steps.length}
            number={offset + i + 1}
            language={language}
            pictures={pictures}
            handlers={rows}
          />
        )}
      />
    </EditorGroup>
  );
});
