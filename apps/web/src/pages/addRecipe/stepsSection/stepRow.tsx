import type { ReactNode } from "react";
import type { RowEditing } from "../utils/useListEditing";
import type { StepPictureControls } from "./stepPicture";
import type { MenuSheetItem } from "@/components/dialogs/menuSheet/menuSheet";
import type { Step } from "@/models/recipe";
import { TextArea, TextField } from "@heroui/react";
import { stepTimers, timerOff } from "@risu/shared/stepTimer";
import { ImageOff, ImagePlus, ListChecks, Timer } from "lucide-react";
import { memo, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { PictureInput } from "@/components/fields/pictureInput/pictureInput";
import { StepNumber } from "@/components/recipe/stepNumber/stepNumber";
import { RowMenu } from "../rowMenu/rowMenu";
import { rowHandlersAt } from "../utils/useListEditing";
import { StepIngredientLinks } from "./stepIngredientLinks";
import { StepLinksSheet } from "./stepLinksSheet";
import { StepTimerChips } from "./stepTimerChips";
import { StepTimerSheet } from "./stepTimerSheet";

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

/** A step: its text, and under it only what is set (picture, timers, linked ingredients). Setting them is in its ⋯ menu. */
export const StepRow = memo(({ step, handle, index, count, number, language, pictures, handlers }: StepRowProps) => {
  const { t } = useTranslation("editor");
  const { onChange, onMove, onRemove, onEnter } = rowHandlersAt(index, handlers);
  const [sheet, setSheet] = useState<"timer" | "links" | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const found = useMemo(() => stepTimers({ text: step.text }, language), [step.text, language]);
  const picture = pictures.srcFor(step.id);
  const name = t("steps.stepNumber", { number });
  const hasTimer = step.timer !== undefined || found.length > 0;

  const setTimer = (timer: Step["timer"]) => {
    const { timer: _old, ...rest } = step;
    onChange(timer === undefined ? rest : { ...rest, timer });
  };
  const sheetProps = (which: "timer" | "links") => ({ isOpen: sheet === which, onOpenChange: (isOpen: boolean) => setSheet(isOpen ? which : null) });

  const actions: MenuSheetItem[] = [
    { id: "picture", title: picture ? t("steps.replacePicture") : t("steps.addPicture"), icon: <ImagePlus />, onPress: () => fileRef.current?.click() },
    ...(picture ? [{ id: "removePicture", title: t("steps.removePicture"), icon: <ImageOff />, onPress: () => pictures.remove(step.id) }] : []),
    { id: "timer", title: hasTimer ? t("stepTimer.change") : t("stepTimer.add"), icon: <Timer />, opensMore: true, onPress: () => setSheet("timer") },
    { id: "links", title: t("steps.linkIngredients"), icon: <ListChecks />, opensMore: true, onPress: () => setSheet("links") },
  ];

  return (
    <div className="step-row">
      {/* The number sits above the grip, so the text gets the rest of the width */}
      <div className="step-row__start">
        <StepNumber step={number} />
        {handle}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <TextField isRequired aria-label={name} value={step.text} onChange={(text) => onChange({ ...step, text })}>
          <TextArea rows={3} className="text-area--grow" placeholder={t("steps.placeholder")} onKeyDown={onEnter} />
        </TextField>
        {picture && <img src={picture} alt={t("steps.pictureOf", { number })} className="step-picture-thumb" />}
        <div className="flex flex-wrap items-center gap-1.5 empty:hidden">
          {step.timer !== timerOff && <StepTimerChips step={step} found={found} onOpen={() => setSheet("timer")} />}
          <StepIngredientLinks refs={step.ingredientRefs} onOpen={() => setSheet("links")} />
        </div>
      </div>
      <RowMenu name={name} index={index} count={count} onMove={onMove} removeLabel={t("steps.delete")} onRemove={onRemove} actions={actions} />
      <PictureInput ref={fileRef} onPick={(file) => pictures.pick(step.id, file)} />
      <StepTimerSheet {...sheetProps("timer")} stepNumber={number} timer={step.timer} found={found} onApply={setTimer} />
      <StepLinksSheet {...sheetProps("links")} stepNumber={number} refs={step.ingredientRefs} onApply={(ingredientRefs) => onChange({ ...step, ingredientRefs })} />
    </div>
  );
});
