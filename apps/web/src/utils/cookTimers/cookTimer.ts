/** Stores the end time, not a count, so a reload or a sleeping phone loses no time */
export interface CookTimer {
  id: string;
  /** The step it belongs to, by id, so it stays with its step when the step moves */
  stepId: string;
  /** None for one added from the menu */
  offer?: number;
  /** What it was started with, in seconds, and for a range the longer end */
  seconds: number;
  maxSeconds?: number;
  /** How long it runs in all, with the time added since */
  totalSeconds: number;
  /** The length of the current run, for the progress bar: a run after ringing starts the bar again */
  runSeconds: number;
  /** When it ends, in ms since 1970; null while paused */
  endsAt: number | null;
  /** What was left when it was paused, in ms */
  pausedLeft: number | null;
  /**
   * When the open page first saw it ringing, in ms: the minute of sound counts from here. Ignored when older
   * than `endsAt`, as the timer ran again since.
   */
  ringingSince?: number;
}

/** "missed": it ended while the page was gone (before `loadedAt`), so no sound, only a note */
export type TimerState = "running" | "paused" | "ringing" | "missed";

/** How long a timer rings before it falls silent; it stays shown as done until stopped */
export const RING_MS = 60_000;

export function newTimer(id: string, stepId: string, now: number, seconds: number, maxSeconds?: number, offer?: number): CookTimer {
  return {
    id,
    stepId,
    ...(offer === undefined ? {} : { offer }),
    seconds,
    ...(maxSeconds === undefined ? {} : { maxSeconds }),
    totalSeconds: seconds,
    runSeconds: seconds,
    endsAt: now + seconds * 1000,
    pausedLeft: null,
  };
}

export function remainingMs(timer: CookTimer, now: number): number {
  if (timer.pausedLeft !== null) return timer.pausedLeft;
  return Math.max(0, (timer.endsAt ?? now) - now);
}

export function timerState(timer: CookTimer, now: number, loadedAt: number): TimerState {
  if (timer.pausedLeft !== null || timer.endsAt === null) return "paused";
  if (timer.endsAt > now) return "running";
  return timer.endsAt < loadedAt ? "missed" : "ringing";
}

function ringingSince(timer: CookTimer): number | undefined {
  const { ringingSince: since, endsAt } = timer;
  return since !== undefined && endsAt !== null && since >= endsAt ? since : undefined;
}

export function isSounding(timer: CookTimer, now: number, loadedAt: number): boolean {
  return timerState(timer, now, loadedAt) === "ringing" && now - (ringingSince(timer) ?? now) < RING_MS;
}

/** Returns the same list when nothing is new */
export function noticeRinging(timers: CookTimer[], now: number, loadedAt: number): CookTimer[] {
  const isNew = (timer: CookTimer) => timerState(timer, now, loadedAt) === "ringing" && ringingSince(timer) === undefined;
  return timers.some(isNew) ? timers.map((timer) => (isNew(timer) ? { ...timer, ringingSince: now } : timer)) : timers;
}

/** An ended one does not keep a finished session going */
export function hasRunningTimers(timers: CookTimer[], now: number): boolean {
  return timers.some((timer) => timer.pausedLeft !== null || timer.endsAt === null || timer.endsAt > now);
}

export function timerProgress(timer: CookTimer, now: number): number {
  const run = timer.runSeconds * 1000;
  return run <= 0 ? 1 : Math.min(1, Math.max(0, 1 - remainingMs(timer, now) / run));
}

/** How long ago it ended, in ms (0 while it runs) */
export function endedAgoMs(timer: CookTimer, now: number): number {
  return timer.endsAt === null ? 0 : Math.max(0, now - timer.endsAt);
}

/**
 * A range first offers half of the rest ("10–15 minutes": +2½ min), then what is left up to its longer end;
 * after that, and for any other timer, a minute
 */
export function extensionSeconds(timer: CookTimer): number {
  const { seconds, maxSeconds, totalSeconds } = timer;
  if (maxSeconds === undefined || totalSeconds >= maxSeconds) return 60;
  return totalSeconds <= seconds ? Math.max(1, Math.round((maxSeconds - seconds) / 2)) : maxSeconds - totalSeconds;
}

/** A finished timer runs again with a new progress bar */
export function addTime(timer: CookTimer, seconds: number, now: number): CookTimer {
  const totalSeconds = timer.totalSeconds + seconds;
  if (timer.pausedLeft !== null) {
    return { ...timer, totalSeconds, runSeconds: timer.runSeconds + seconds, pausedLeft: timer.pausedLeft + seconds * 1000 };
  }
  if (timer.endsAt !== null && timer.endsAt > now) {
    return { ...timer, totalSeconds, runSeconds: timer.runSeconds + seconds, endsAt: timer.endsAt + seconds * 1000 };
  }
  return { ...timer, totalSeconds, runSeconds: seconds, endsAt: now + seconds * 1000 };
}

export function pauseTimer(timer: CookTimer, now: number): CookTimer {
  if (timer.pausedLeft !== null || timer.endsAt === null || timer.endsAt <= now) return timer;
  return { ...timer, endsAt: null, pausedLeft: timer.endsAt - now };
}

export function resumeTimer(timer: CookTimer, now: number): CookTimer {
  if (timer.pausedLeft === null) return timer;
  return { ...timer, endsAt: now + timer.pausedLeft, pausedLeft: null };
}
