import type { EffectiveTimer } from "@risu/shared/stepTimer";
import type { FC } from "react";
import { Button } from "@heroui/react";
import { Timer } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useTimerText } from "../../../hooks/useTimerText";

/** "Start 15 min timer" under a step's title; a range is named whole ("10–15 min") and starts at its shorter end */
export const TimerOffer: FC<{ timer: EffectiveTimer; onStart: () => void }> = ({ timer, onStart }) => {
  const { t } = useTranslation("recipe");
  const text = useTimerText();
  return (
    <Button className="cook-timer-offer" fullWidth onPress={onStart}>
      <Timer />
      {t("timer.start", { duration: timer.maxSeconds === undefined ? text.duration(timer.seconds) : text.span(timer.seconds, timer.maxSeconds) })}
    </Button>
  );
};
