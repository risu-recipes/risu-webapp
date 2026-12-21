import type { EffectiveTimer } from "@risu/shared/stepTimer";
import type { FC } from "react";
import type { CookTimers } from "./useCookTimers";
import { TimerCard } from "./timerCard";
import { TimerOffer } from "./timerOffer";

interface StepTimersProps {
  stepId: string;
  /** The timers the step offers (its own time, or the times in its text) */
  offers: EffectiveTimer[];
  timers: CookTimers;
}

/** Under the step's title: an offer for each of its times, or the timer started from it; then timers added from the menu */
export const StepTimers: FC<StepTimersProps> = ({ stepId, offers, timers }) => {
  const started = timers.timers.filter((timer) => timer.stepId === stepId);
  const added = started.filter((timer) => timer.offer === undefined || timer.offer >= offers.length);
  if (offers.length === 0 && added.length === 0) return null;
  return (
    <div className="flex flex-col gap-2.5">
      {offers.map((offer, index) => {
        const timer = started.find((candidate) => candidate.offer === index);
        return timer
          ? <TimerCard key={timer.id} timer={timer} timers={timers} />
          // The offers of a step never change while it is shown
          // eslint-disable-next-line react/no-array-index-key
          : <TimerOffer key={index} timer={offer} onStart={() => timers.start(stepId, offer.seconds, offer.maxSeconds, index)} />;
      })}
      {added.map((timer) => <TimerCard key={timer.id} timer={timer} timers={timers} />)}
    </div>
  );
};
