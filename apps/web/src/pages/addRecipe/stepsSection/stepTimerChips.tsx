import type { EffectiveTimer } from "@risu/shared/stepTimer";
import type { FC } from "react";
import type { Step } from "../../../models/recipe";
import { Button } from "@heroui/react";
import { timerOff } from "@risu/shared/stepTimer";
import { Timer } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useTimerText } from "../../../hooks/useTimerText";

interface StepTimerChipsProps {
  step: Step;
  /** The times the step's text names */
  found: EffectiveTimer[];
  /** Opens the sheet of the step's timer */
  onOpen: () => void;
}

/** What cooking mode times for a step: its own time, else the times its text names; nothing when there is none */
export const StepTimerChips: FC<StepTimerChipsProps> = ({ step, found, onOpen }) => {
  const { t } = useTranslation("editor");
  const text = useTimerText();
  if (step.timer === timerOff) return null;
  const own = step.timer;
  const shown = own ? [{ ...own, start: 0 }] : found;
  return shown.map((timer) => {
    const time = text.span(timer.seconds, timer.maxSeconds);
    return (
      <Button key={timer.start} size="sm" className="step-chip" aria-label={own ? t("stepTimer.ownLabel", { time }) : t("stepTimer.fromTextLabel", { time })} onPress={onOpen}>
        <Timer />
        {time}
      </Button>
    );
  });
};
