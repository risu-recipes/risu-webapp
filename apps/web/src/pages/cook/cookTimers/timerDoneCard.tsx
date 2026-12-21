import type { FC } from "react";
import type { CookTimer } from "../../../utils/cookTimers/cookTimer";
import type { CookTimers } from "./useCookTimers";
import { Button } from "@heroui/react";
import { BellRing } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useTimerText } from "../../../hooks/useTimerText";
import { endedAgoMs, extensionSeconds } from "../../../utils/cookTimers/cookTimer";
import { elapsedClockText } from "../../../utils/cookTimers/timerText";
import { useEndedText } from "./useEndedText";

/** A timer of the step shown that is up: more time (the rest of a range, or a minute) or stop */
export const TimerDoneCard: FC<{ timer: CookTimer; timers: CookTimers }> = ({ timer, timers }) => {
  const { t } = useTranslation("recipe");
  const text = useTimerText();
  const endedText = useEndedText();
  const isMissed = timers.stateOf(timer) === "missed";
  const extra = text.duration(extensionSeconds(timer));
  let note: string;
  if (timer.maxSeconds !== undefined) note = t("timer.recipeSays", { range: text.span(timer.seconds, timer.maxSeconds) });
  else if (isMissed) note = endedText(timer, timers.now);
  else note = t("timer.endedAgo", { time: elapsedClockText(endedAgoMs(timer, timers.now)) });

  return (
    <div role="status" className="cook-timer-card cook-timer-card--done">
      <div className="flex items-center gap-3">
        <BellRing className="size-6 shrink-0" aria-hidden="true" />
        <div className="min-w-0">
          <p className="cook-timer-card__title">{t("timer.upTitle", { duration: text.duration(timer.totalSeconds) })}</p>
          <p className="text-sm">{note}</p>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Button className="cook-timer-done__more" aria-label={t("timer.addLabel", { duration: extra })} onPress={() => timers.extend(timer.id)}>
          {t("timer.add", { duration: extra })}
        </Button>
        <Button className="cook-timer-done__stop" onPress={() => timers.stop(timer.id)}>
          {t("timer.stopShort")}
        </Button>
      </div>
    </div>
  );
};
