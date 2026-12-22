import type { ReactNode } from "react";
import type { Step } from "../../../models/recipe";
import type { RowEditing } from "../utils/useListEditing";
import type { StepPictureControls } from "./stepPicture";
import { TextArea, TextField } from "@heroui/react";
import { memo } from "react";
import { useTranslation } from "react-i18next";
import { StepNumber } from "../../../components/stepNumber/stepNumber";
import { RowMenu } from "../rowMenu/rowMenu";
import { rowHandlersAt } from "../utils/useListEditing";
import { StepIngredientLinks } from "./stepIngredientLinks";
import { StepPicture } from "./stepPicture";
import { StepTimerChips } from "./stepTimerChips";

interface StepRowProps {
  step: Step;
  /** The drag handle that moves the row */
  handle: ReactNode;
  /** Index within the group, for moving */
  index: number;
  count: number;
  /** Number shown to the user, counted across groups like the recipe view and cook mode */
  number: number;
  /** The recipe's language, for reading the times in the text */
  language: string;
  pictures: StepPictureControls;
  /** The list's handlers, the same for every row, so the other rows skip rendering */
  handlers: RowEditing<Step>;
}

export const StepRow = memo(({
  step,
  handle,
  index,
  count,
  number,
  language,
  pictures,
  handlers,
}: StepRowProps) => {
  const { t } = useTranslation("editor");
  const { onChange, onMove, onRemove, onEnter } = rowHandlersAt(index, handlers);
  const setRefs = (ingredientRefs: string[]) =>
    onChange({ ...step, ingredientRefs });

  return (
    <div className="flex items-start gap-1">
      {/* The number sits above the grip, so the text gets the rest of the width */}
      <div className="flex flex-col items-center gap-1 pt-2.5">
        <StepNumber step={number} />
        {handle}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex items-start gap-1">
          <TextField
            isRequired
            aria-label={t("steps.stepNumber", { number })}
            className="min-w-0 flex-1"
            value={step.text}
            onChange={(text) => onChange({ ...step, text })}
          >
            <TextArea rows={3} placeholder={t("steps.placeholder")} onKeyDown={onEnter} />
          </TextField>
          <RowMenu
            index={index}
            count={count}
            onMove={onMove}
            onRemove={onRemove}
          />
        </div>
        <div>
          <StepPicture
            src={pictures.srcFor(step.id)}
            stepNumber={number}
            onPick={(file) => pictures.pick(step.id, file)}
            onRemove={() => pictures.remove(step.id)}
          />
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <StepTimerChips step={step} language={language} stepNumber={number} onChange={onChange} />
          <StepIngredientLinks refs={step.ingredientRefs} onChange={setRefs} />
        </div>
      </div>
    </div>
  );
});
