import { z } from "zod";
import { findDurations } from "./duration/findDurations";

/** The longest timer a step can have: a day */
export const maxTimerSeconds = 24 * 60 * 60;

const timerSeconds = z.number().int().min(1).max(maxTimerSeconds);

/** A time of the step's own, instead of the one its text names: one time, or a range ("10–15 minutes") */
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

/** The value of a step's `timer` that turns its timer off, also when the text names a time */
export const timerOff = "off";

/**
 * A step's timer in cooking mode. Left out, cooking mode finds the times its text names ("simmer 10–15 minutes");
 * an object is a time of its own; "off" means no timer, whatever the text says.
 */
export const stepTimerSchema = z
  .union([z.literal(timerOff), ownTimerSchema])
  .describe("Left out: the times named in the text become timers in cooking mode. An object: one timer of this length instead. \"off\": no timer.");
export type StepTimer = z.output<typeof stepTimerSchema>;

/** A timer cooking mode offers for a step */
export interface EffectiveTimer {
  seconds: number;
  maxSeconds?: number;
  /** "text" when it was found in the step's text, with where (for underlining); "own" for the step's own time */
  source: "text" | "own";
  start?: number;
  end?: number;
}

/**
 * The timers of a step: its own time, none when it is off, else the times its text names (those of more than a day
 * are left out, a range end past a day is dropped). `language` is the recipe's, which wins when languages disagree.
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
