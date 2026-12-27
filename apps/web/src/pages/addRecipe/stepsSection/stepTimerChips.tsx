import type { EffectiveTimer } from "@risu/shared/stepTimer";
import type { FC } from "react";
import type { Step } from "@/models/recipe";
import { Button } from "@heroui/react";
import { timerOff } from "@risu/shared/stepTimer";
import { Timer } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useTimerText } from "@/hooks/useTimerText";

interface StepTimerChipsProps {
  step: Step;
  found: EffectiveTimer[];
  onOpen: () => void;
}

/** The step's own time, else those in its text */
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
