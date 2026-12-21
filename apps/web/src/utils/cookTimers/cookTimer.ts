/**
 * A timer of cooking mode. It keeps the time it ends at, never a count in memory, so a reload or a phone that slept
 * does not lose time: what is left is always `endsAt` minus now.
 */
export interface CookTimer {
  id: string;
  /** The step it belongs to, by id, so it stays with its step when the step moves */
  stepId: string;
  /** Which of the step's timers it was started from; none for one added from the menu */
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
   * When the open page first saw it ringing, in ms: the minute of sound counts from then, not from `endsAt`, as a tab in
   * the background may see it only a while later. Older than `endsAt` once it ran again, and so not counted.
   */
  ringingSince?: number;
}

/**
 * "running", "paused", "ringing" (it ended while cooking mode was open) or "missed" (it ended while the page was gone,
 * before `loadedAt`: no sound then, only a note).
 */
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

/** What is left in ms, never below 0 */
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

/** Whether it should make a sound now: the page first saw it ringing less than a minute ago (or sees it just now) */
export function isSounding(timer: CookTimer, now: number, loadedAt: number): boolean {
  return timerState(timer, now, loadedAt) === "ringing" && now - (ringingSince(timer) ?? now) < RING_MS;
}

/** Notes when each timer that rings was first seen ringing; the same list when there is nothing new */
export function noticeRinging(timers: CookTimer[], now: number, loadedAt: number): CookTimer[] {
  const isNew = (timer: CookTimer) => timerState(timer, now, loadedAt) === "ringing" && ringingSince(timer) === undefined;
  return timers.some(isNew) ? timers.map((timer) => (isNew(timer) ? { ...timer, ringingSince: now } : timer)) : timers;
}

/** Whether any timer still runs or is paused: one that ended does not keep a finished session going */
export function hasRunningTimers(timers: CookTimer[], now: number): boolean {
  return timers.some((timer) => timer.pausedLeft !== null || timer.endsAt === null || timer.endsAt > now);
}

/** How far the current run is, 0 to 1 */
export function timerProgress(timer: CookTimer, now: number): number {
  const run = timer.runSeconds * 1000;
  return run <= 0 ? 1 : Math.min(1, Math.max(0, 1 - remainingMs(timer, now) / run));
}

/** How long ago it ended, in ms (0 while it runs) */
export function endedAgoMs(timer: CookTimer, now: number): number {
  return timer.endsAt === null ? 0 : Math.max(0, now - timer.endsAt);
}

/**
 * The time offered once it is done. A range ("10–15 minutes") starts at its shorter end and offers half of the rest
 * first (+2½ min), then what is left up to the longer end; after that, and for any other timer, a minute.
 */
export function extensionSeconds(timer: CookTimer): number {
  const { seconds, maxSeconds, totalSeconds } = timer;
  if (maxSeconds === undefined || totalSeconds >= maxSeconds) return 60;
  return totalSeconds <= seconds ? Math.max(1, Math.round((maxSeconds - seconds) / 2)) : maxSeconds - totalSeconds;
}

/**
 * Adds time: to a running or paused timer it adds to what is left; one that is done runs again for that time, with a
 * new progress bar.
 */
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
