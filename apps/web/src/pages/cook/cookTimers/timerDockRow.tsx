import type { FC } from "react";
import type { DockTimer } from "./timerDock";
import type { CookTimers } from "./useCookTimers";
import { Button } from "@heroui/react";
import { BellRing, ChevronRight, Pause, Timer, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useTimerText } from "../../../hooks/useTimerText";
import { endedAgoMs, extensionSeconds, remainingMs, timerProgress } from "../../../utils/cookTimers/cookTimer";
import { countdownText, elapsedClockText } from "../../../utils/cookTimers/timerText";
import { useEndedText } from "./useEndedText";

/** One timer of another step: running (with its progress as the background), done (more time or stop), or missed */
export const TimerDockRow: FC<{ entry: DockTimer; timers: CookTimers; onGoTo: () => void }> = ({ entry, timers, onGoTo }) => {
  const { t } = useTranslation("recipe");
  const text = useTimerText();
  const endedText = useEndedText();
  const { timer, group } = entry;
  const number = entry.stepIndex + 1;
  const state = timers.stateOf(timer);
  const stepLabel = group ? t("cook.stepLabel", { number, group }) : t("cook.stepLabelNoGroup", { number });

  if (state === "ringing") {
    const ago = elapsedClockText(endedAgoMs(timer, timers.now));
    const extra = text.duration(extensionSeconds(timer));
    return (
      <div role="status" className="cook-timer-row cook-timer-row--done">
        <BellRing className="size-6 shrink-0" aria-hidden="true" />
        <div className="me-auto min-w-0">
          <p className="font-bold">{t("timer.stepDone", { number })}</p>
          <p className="truncate text-xs">{group ? t("timer.doneAgo", { group, time: ago }) : t("timer.doneAgoNoGroup", { time: ago })}</p>
        </div>
        <Button size="sm" className="cook-timer-done__more" aria-label={t("timer.addLabel", { duration: extra })} onPress={() => timers.extend(timer.id)}>
          {t("timer.add", { duration: extra })}
        </Button>
        <Button size="sm" className="cook-timer-done__stop" onPress={() => timers.stop(timer.id)}>
          {t("timer.stopShort")}
        </Button>
      </div>
    );
  }

  if (state === "missed") {
    return (
      <div className="cook-timer-row cook-timer-row--missed">
        <BellRing className="text-accent-ink size-4.5 shrink-0" aria-hidden="true" />
        <span className="me-auto truncate">{stepLabel}</span>
        <span className="text-accent-ink text-xs font-semibold">{endedText(timer, timers.now)}</span>
        <Button isIconOnly size="sm" variant="ghost" aria-label={t("timer.dismiss")} onPress={() => timers.stop(timer.id)}>
          <X />
        </Button>
      </div>
    );
  }

  return (
    <Button className="cook-timer-row" fullWidth onPress={onGoTo}>
      <span className="cook-timer-row__fill" style={{ width: `${timerProgress(timer, timers.now) * 100}%` }} aria-hidden="true" />
      <Timer className="text-accent-ink" aria-hidden="true" />
      <span className="me-auto truncate">{stepLabel}</span>
      {state === "paused" && (
        <>
          <Pause className="text-muted" aria-hidden="true" />
          <span className="sr-only">{t("timer.pausedLabel")}</span>
        </>
      )}
      <span className="cook-timer-row__time">{countdownText(remainingMs(timer, timers.now))}</span>
      <ChevronRight className="text-muted" aria-hidden="true" />
    </Button>
  );
};
