import type { CookTimer, TimerState } from "../../../utils/cookTimers/cookTimer";
import { useCallback, useEffect, useState } from "react";
import { playAlarm, unlockAlarm } from "../../../utils/cookTimers/alarm";
import { addTime, extensionSeconds, isSounding, newTimer, noticeRinging, pauseTimer, resumeTimer, timerState } from "../../../utils/cookTimers/cookTimer";
import { getCookTimers, setCookTimers } from "../../../utils/cookTimers/timerStorage";
import { generateId } from "../../../utils/idUtils";

/** How often the alarm sounds again while a timer rings */
const ALARM_REPEAT_MS = 2000;

export interface CookTimers {
  timers: CookTimer[];
  /** The time the countdowns are drawn at, moved on every second while there are timers */
  now: number;
  stateOf: (timer: CookTimer) => TimerState;
  /** Timers that still run, are paused or ring: leaving cooking mode would stop them */
  activeCount: number;
  start: (stepId: string, seconds: number, maxSeconds?: number, offer?: number) => void;
  addMinute: (id: string) => void;
  /** Runs a timer that is done again, for the time it offers (a minute, or the next part of a range) */
  extend: (id: string) => void;
  pause: (id: string) => void;
  resume: (id: string) => void;
  stop: (id: string) => void;
  clear: () => void;
}

export interface CookTimersOptions {
  /** Drops the stored timers, for a session that begins again at the first step */
  startsOver?: boolean;
  /** The steps of the recipe: a timer of a step that is gone (the recipe changed) is left out and dropped */
  stepIds?: readonly string[];
}

/**
 * The timers of one cooking session, kept on the device with the time each ends at, so they go on after a reload.
 * A timer that ended while the page was gone shows as missed; one that ends while it is open rings for a minute.
 */
export function useCookTimers(sessionKey: string, { startsOver = false, stepIds }: CookTimersOptions = {}): CookTimers {
  // A session that starts over (opened again after the last step) leaves the old timers behind
  const [stored, setStored] = useState(() => {
    if (!startsOver) return getCookTimers(sessionKey);
    setCookTimers(sessionKey, []);
    return [];
  });
  const [loadedAt] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  const timers = stepIds ? stored.filter((timer) => stepIds.includes(timer.stepId)) : stored;
  const hasTimers = timers.length > 0;
  // The next time a timer ends, to be woken right then: a tab in the background runs the interval only now and then
  const nextEnd = Math.min(...timers.map((timer) => (timer.endsAt !== null && timer.endsAt > now ? timer.endsAt : Infinity)));

  /** Moves the clock on, and notes the timers it finds ringing, so their minute of sound starts now */
  const advance = useCallback(() => {
    const at = Date.now();
    setNow(at);
    setStored((list) => noticeRinging(list, at, loadedAt));
  }, [loadedAt]);

  useEffect(() => {
    if (!Number.isFinite(nextEnd)) return;
    const timeout = setTimeout(advance, Math.max(0, nextEnd - Date.now()));
    return () => clearTimeout(timeout);
  }, [nextEnd, advance]);

  useEffect(() => {
    if (!hasTimers) return;
    // Browsers slow down intervals in the background, so the time is read again when the page shows
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") advance();
    };
    const interval = setInterval(advance, 1000);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [hasTimers, advance]);

  useEffect(() => {
    window.addEventListener("pointerdown", unlockAlarm);
    window.addEventListener("keydown", unlockAlarm);
    return () => {
      window.removeEventListener("pointerdown", unlockAlarm);
      window.removeEventListener("keydown", unlockAlarm);
    };
  }, []);

  const isRinging = timers.some((timer) => isSounding(timer, now, loadedAt));
  useEffect(() => {
    if (!isRinging) return;
    playAlarm();
    const interval = setInterval(playAlarm, ALARM_REPEAT_MS);
    return () => clearInterval(interval);
  }, [isRinging]);

  const update = (change: (timers: CookTimer[], at: number) => CookTimer[]) => {
    const at = Date.now();
    const next = noticeRinging(change(timers, at), at, loadedAt);
    setStored(next);
    setNow(at);
    setCookTimers(sessionKey, next);
  };
  const updateOne = (id: string, change: (timer: CookTimer, at: number) => CookTimer) =>
    update((list, at) => list.map((timer) => (timer.id === id ? change(timer, at) : timer)));

  const stateOf = (timer: CookTimer) => timerState(timer, now, loadedAt);

  return {
    timers,
    now,
    stateOf,
    activeCount: timers.filter((timer) => stateOf(timer) !== "missed").length,
    start: (stepId, seconds, maxSeconds, offer) => update((list, at) => [...list, newTimer(generateId(), stepId, at, seconds, maxSeconds, offer)]),
    addMinute: (id) => updateOne(id, (timer, at) => addTime(timer, 60, at)),
    extend: (id) => updateOne(id, (timer, at) => addTime(timer, extensionSeconds(timer), at)),
    pause: (id) => updateOne(id, pauseTimer),
    resume: (id) => updateOne(id, resumeTimer),
    stop: (id) => update((list) => list.filter((timer) => timer.id !== id)),
    clear: () => update(() => []),
  };
}
