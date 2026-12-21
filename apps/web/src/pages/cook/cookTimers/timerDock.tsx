import type { FC } from "react";
import type { CookTimer } from "../../../utils/cookTimers/cookTimer";
import type { CookTimers } from "./useCookTimers";
import { remainingMs } from "../../../utils/cookTimers/cookTimer";
import { TimerDockRow } from "./timerDockRow";

export interface DockTimer {
  timer: CookTimer;
  /** Flat index of its step, and the step's group */
  stepIndex: number;
  group: string;
}

/** Done ones first (they ask for something), then the one that ends soonest */
const order = (timers: CookTimers) => (a: DockTimer, b: DockTimer) => {
  const isDone = (entry: DockTimer) => Number(["ringing", "missed"].includes(timers.stateOf(entry.timer)));
  return isDone(b) - isDone(a) || remainingMs(a.timer, timers.now) - remainingMs(b.timer, timers.now);
};

/** Above the buttons: the timers of the other steps; tapping one goes to its step */
export const TimerDock: FC<{ entries: DockTimer[]; timers: CookTimers; onGoTo: (stepIndex: number) => void }> = ({ entries, timers, onGoTo }) => {
  if (entries.length === 0) return null;
  return (
    <div className="mb-2.5 flex flex-col gap-1.5">
      {[...entries].sort(order(timers)).map((entry) => (
        <TimerDockRow key={entry.timer.id} entry={entry} timers={timers} onGoTo={() => onGoTo(entry.stepIndex)} />
      ))}
    </div>
  );
};
