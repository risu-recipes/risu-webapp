import type { FC } from "react";
import type { CookTimer } from "../../../utils/cookTimers/cookTimer";
import type { CookTimers } from "./useCookTimers";
import { Button, ProgressBar } from "@heroui/react";
import { Pause, Play, Timer, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useTimerText } from "../../../hooks/useTimerText";
import { remainingMs, timerProgress } from "../../../utils/cookTimers/cookTimer";
import { countdownText } from "../../../utils/cookTimers/timerText";
import { TimerDoneCard } from "./timerDoneCard";

/** A timer of the step shown: the time left, a minute more, pause and stop, and how far it is */
export const TimerCard: FC<{ timer: CookTimer; timers: CookTimers }> = ({ timer, timers }) => {
  const { t } = useTranslation("recipe");
  const text = useTimerText();
  const state = timers.stateOf(timer);
  if (state === "ringing" || state === "missed") return <TimerDoneCard timer={timer} timers={timers} />;

  const isPaused = state === "paused";
  const total = text.duration(timer.totalSeconds);
  const left = remainingMs(timer, timers.now);
  return (
    <div role="timer" className="cook-timer-card" data-paused={isPaused || undefined}>
      <div className="flex flex-wrap items-center gap-2">
        <Timer className="cook-timer-card__icon" aria-hidden="true" />
        <span className="cook-timer-card__time me-auto">{countdownText(left)}</span>
        {/* Stays together: with an hour or more on the clock it goes below the time on a phone */}
        <div className="ms-auto flex items-center gap-2">
          <Button variant="tertiary" aria-label={t("timer.addLabel", { duration: text.duration(60) })} onPress={() => timers.addMinute(timer.id)}>
            {t("timer.add", { duration: text.duration(60) })}
          </Button>
          <div className="flex">
            {isPaused
              ? (
                  <Button isIconOnly variant="tertiary" aria-label={t("timer.resume")} onPress={() => timers.resume(timer.id)}>
                    <Play />
                  </Button>
                )
              : (
                  <Button isIconOnly variant="tertiary" aria-label={t("timer.pause")} onPress={() => timers.pause(timer.id)}>
                    <Pause />
                  </Button>
                )}
            <Button isIconOnly variant="tertiary" aria-label={t("timer.stop")} onPress={() => timers.stop(timer.id)}>
              <X />
            </Button>
          </div>
        </div>
      </div>
      <ProgressBar aria-label={total} value={timerProgress(timer, timers.now) * 100} size="sm">
        <ProgressBar.Track>
          <ProgressBar.Fill />
        </ProgressBar.Track>
      </ProgressBar>
      <p className="hint">
        {isPaused ? t("timer.paused", { duration: total }) : t("timer.readyAt", { duration: total, time: text.clockTime(timers.now + left) })}
      </p>
    </div>
  );
};
