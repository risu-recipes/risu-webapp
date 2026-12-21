import type { FC } from "react";
import type { Step } from "../../../models/recipe";
import { Button, CloseButton, useOverlayState } from "@heroui/react";
import { stepTimers, timerOff } from "@risu/shared/stepTimer";
import { Timer, TimerOff } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useTimerText } from "../../../hooks/useTimerText";
import { StepTimerSheet } from "./stepTimerSheet";

interface StepTimerChipsProps {
  step: Step;
  /** The recipe's language, which wins when the text reads differently in two languages */
  language: string;
  stepNumber: number;
  onChange: (step: Step) => void;
}

/** What cooking mode times for a step: the times its text names, its own time, none, or a way to add one */
export const StepTimerChips: FC<StepTimerChipsProps> = ({ step, language, stepNumber, onChange }) => {
  const { t } = useTranslation("editor");
  const text = useTimerText();
  const sheet = useOverlayState();
  const found = stepTimers({ text: step.text }, language);
  const setTimer = (timer: Step["timer"]) => {
    const { timer: _old, ...rest } = step;
    onChange(timer === undefined ? rest : { ...rest, timer });
  };

  let chips;
  if (step.timer === timerOff) {
    chips = (
      <Button size="sm" className="timer-chip timer-chip--off" aria-label={t("stepTimer.noTimerLabel")} onPress={sheet.open}>
        <TimerOff />
        {t("stepTimer.noTimer")}
      </Button>
    );
  } else if (step.timer) {
    const time = text.span(step.timer.seconds, step.timer.maxSeconds);
    chips = (
      <span className="timer-chip timer-chip--own">
        <Button size="sm" className="timer-chip__press" aria-label={t("stepTimer.ownLabel", { time })} onPress={sheet.open}>
          <Timer />
          {time}
        </Button>
        <CloseButton aria-label={t("stepTimer.removeOwn")} onPress={() => setTimer(undefined)} />
      </span>
    );
  } else if (found.length > 0) {
    chips = found.map((timer) => {
      const time = text.span(timer.seconds, timer.maxSeconds);
      return (
        <Button key={`${timer.start}-${timer.end}`} size="sm" className="timer-chip timer-chip--text" aria-label={t("stepTimer.fromTextLabel", { time })} onPress={sheet.open}>
          <Timer />
          {t("stepTimer.fromText", { time })}
        </Button>
      );
    });
  } else {
    chips = (
      <Button variant="ghost" size="sm" onPress={sheet.open}>
        <Timer />
        {t("stepTimer.add")}
      </Button>
    );
  }

  return (
    <>
      {chips}
      <StepTimerSheet isOpen={sheet.isOpen} onOpenChange={sheet.setOpen} stepNumber={stepNumber} timer={step.timer} found={found} onApply={setTimer} />
    </>
  );
};
