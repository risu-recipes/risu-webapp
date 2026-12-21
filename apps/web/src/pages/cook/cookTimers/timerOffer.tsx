import type { EffectiveTimer } from "@risu/shared/stepTimer";
import type { FC } from "react";
import { Button } from "@heroui/react";
import { Timer } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useTimerText } from "../../../hooks/useTimerText";
import { countdownText } from "../../../utils/cookTimers/timerText";

/** "Start a 15 min timer" under a step's title; a range starts at its shorter end */
export const TimerOffer: FC<{ timer: EffectiveTimer; onStart: () => void }> = ({ timer, onStart }) => {
  const { t } = useTranslation("recipe");
  const text = useTimerText();
  return (
    <Button className="cook-timer-offer" fullWidth onPress={onStart}>
      <Timer />
      <span className="me-auto">{t("timer.offer", { duration: text.duration(timer.seconds) })}</span>
      <span className="cook-timer-offer__time">
        {timer.maxSeconds === undefined ? countdownText(timer.seconds * 1000) : text.span(timer.seconds, timer.maxSeconds)}
      </span>
    </Button>
  );
};
