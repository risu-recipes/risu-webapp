import type { OwnTimer, StepTimer } from "@risu/shared/stepTimer";
import { maxTimerSeconds, timerOff } from "@risu/shared/stepTimer";

export type TimerChoice = "text" | "own" | "off";

export function choiceOf(timer: StepTimer | undefined): TimerChoice {
  if (timer === timerOff) return "off";
  return timer ? "own" : "text";
}

/** NaN for an empty field */
export interface OwnTimerMinutes {
  from: number;
  to: number;
}

const toMinutes = (seconds: number | undefined) => (seconds === undefined ? Number.NaN : Math.round((seconds / 60) * 100) / 100);

/** Own time, else first time in the text, else empty */
export function ownMinutesOf(timer: StepTimer | undefined, found: { seconds: number; maxSeconds?: number }[]): OwnTimerMinutes {
  const start = timer && timer !== timerOff ? timer : found[0];
  return { from: toMinutes(start?.seconds), to: toMinutes(start?.maxSeconds) };
}

export type OwnTimerError = "fromMissing" | "toNotLonger" | "tooLong";

/** "to" may be empty */
export function ownTimerOf({ from, to }: OwnTimerMinutes): { timer: OwnTimer } | { error: OwnTimerError } {
  const seconds = Math.round(from * 60);
  if (!Number.isFinite(seconds) || seconds < 1) return { error: "fromMissing" };
  if (seconds > maxTimerSeconds) return { error: "tooLong" };
  if (!Number.isFinite(to)) return { timer: { seconds } };
  const maxSeconds = Math.round(to * 60);
  if (maxSeconds <= seconds) return { error: "toNotLonger" };
  if (maxSeconds > maxTimerSeconds) return { error: "tooLong" };
  return { timer: { seconds, maxSeconds } };
}

/**
 * The timer is undefined to follow the text. "No timer" for a text without times just removes the own time, so a
 * time typed later becomes a timer again.
 */
export function timerOfChoice(choice: TimerChoice, minutes: OwnTimerMinutes, textHasTimes = true): { timer: StepTimer | undefined } | { error: OwnTimerError } {
  if (choice === "text") return { timer: undefined };
  if (choice === "off") return { timer: textHasTimes ? timerOff : undefined };
  return ownTimerOf(minutes);
}
