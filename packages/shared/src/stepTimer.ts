import { z } from "zod";
import { findDurations } from "./duration/findDurations";

/** The longest timer is a day */
export const maxTimerSeconds = 24 * 60 * 60;

const timerSeconds = z.number().int().min(1).max(maxTimerSeconds);

/** The step's own time or range, used instead of the one its text names */
export const ownTimerSchema = z
  .object({
    seconds: timerSeconds.describe("Seconds the timer runs, 1 to 86400"),
    maxSeconds: timerSeconds.optional().describe("For a range: the longer end in seconds, more than seconds"),
  })
  .refine(({ seconds, maxSeconds }) => maxSeconds === undefined || maxSeconds > seconds, {
    path: ["maxSeconds"],
    message: "maxSeconds must be more than seconds",
  });
export type OwnTimer = z.output<typeof ownTimerSchema>;

/** Off even if the text names a time */
export const timerOff = "off";

/** Left out, cooking mode uses the times found in the step's text */
export const stepTimerSchema = z
  .union([z.literal(timerOff), ownTimerSchema])
  .describe("Left out: the times named in the text become timers in cooking mode. An object: one timer of this length instead. \"off\": no timer.");
export type StepTimer = z.output<typeof stepTimerSchema>;

export interface EffectiveTimer {
  seconds: number;
  maxSeconds?: number;
  /** "text" carries its position, for underlining */
  source: "text" | "own";
  start?: number;
  end?: number;
}

/**
 * The step's own time, none when it is off, else the times in its text. Times over a day are left out, and
 * `language` wins when languages disagree.
 */
export function stepTimers(step: { text: string; timer?: StepTimer }, language?: string): EffectiveTimer[] {
  if (step.timer === timerOff) return [];
  if (step.timer) return [{ ...step.timer, source: "own" }];
  return findDurations(step.text, { preferred: language })
    .filter(({ seconds }) => seconds >= 1 && seconds <= maxTimerSeconds)
    .map(({ seconds, maxSeconds, start, end }) => ({
      seconds,
      ...(maxSeconds !== undefined && maxSeconds <= maxTimerSeconds ? { maxSeconds } : {}),
      source: "text",
      start,
      end,
    }));
}
