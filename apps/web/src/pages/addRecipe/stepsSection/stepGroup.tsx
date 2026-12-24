import type { ReactNode } from "react";
import type { Step, StepCategory } from "../../../models/recipe";
import type { GroupEditing } from "../utils/useGroups";
import type { ListChange } from "../utils/useListEditing";
import type { StepPictureControls } from "./stepPicture";
import { memo, useCallback, useRef } from "react";
import { useTranslation } from "react-i18next";
import { SortableList } from "../../../components/sortableList/sortableList";
import { generateId } from "../../../utils/idUtils";
import { EditorGroup } from "../editorGroup/editorGroup";
import { hasNoSteps } from "../utils/editorRecipe";
import { useFocusAfter } from "../utils/useFocusAfter";
import { useListEditing } from "../utils/useListEditing";
import { StepRow } from "./stepRow";

interface StepGroupProps {
  group: StepCategory;
  index: number;
  count: number;
  isNaming: boolean;
  /** Flat index of the group's first step */
  offset: number;
  /** The recipe's language, for reading the times in the steps */
  language: string;
  pictures: StepPictureControls;
  /** The same for every group */
  editing: GroupEditing<StepCategory>;
  end?: ReactNode;
}

const newStep = (): Step => ({ id: generateId(), text: "", ingredientRefs: [] });

export const StepGroup = memo(({
  group,
  index,
  count,
  isNaming,
  offset,
  language,
  pictures,
  editing: { update, move, remove, setNaming },
  end,
}: StepGroupProps) => {
  const { t } = useTranslation("editor");
  const { steps } = group;
  const setSteps: ListChange<Step> = useCallback((change) =>
    update(index, (current) => ({ ...current, steps: change(current.steps) })), [update, index]);
  const listRef = useRef<HTMLDivElement>(null);
  const focusLast = useFocusAfter(() => [...listRef.current?.querySelectorAll("textarea") ?? []].at(-1)?.focus());
  const rows = useListEditing(setSteps, newStep, steps.length, focusLast);

  return (
    <EditorGroup
      name={group.name}
      onNameChange={(name) => update(index, (current) => ({ ...current, name }))}
      index={index}
      count={count}
      onMove={(up) => move(index, up)}
      onRemove={() => remove(index)}
      isNaming={isNaming}
      onNamingChange={(isOn) => setNaming(isOn ? index : null)}
      isEmpty={hasNoSteps(group, (id) => pictures.srcFor(id) !== null)}
      addLabel={t("steps.add")}
      onAdd={rows.add}
      end={end}
    >
      <div ref={listRef}>
        <SortableList
          items={steps}
          getId={(step, i) => step.id || `row-${i}`}
          getName={(_step, i) => t("steps.stepNumber", { number: offset + i + 1 })}
          onReorder={rows.reorder}
          className="flex flex-col gap-4 not-empty:py-1"
          renderItem={(step, i, handle) => (
            <StepRow
              step={step}
              handle={handle}
              index={i}
              count={steps.length}
              number={offset + i + 1}
              language={language}
              pictures={pictures}
              handlers={rows}
            />
          )}
        />
      </div>
    </EditorGroup>
  );
});
