/**
 * A length of time in the units it reads best in: "45 s", "15 min", "2½ min", "1 min 15 s", "2 h", "1 h 30 min".
 * `value` is a number or a whole number with "½"; the component puts the words around it.
 */
export type DurationParts =
  | { kind: "seconds"; value: string } |
  { kind: "minutes"; value: string } |
  { kind: "minutesSeconds"; minutes: string; seconds: string } |
  { kind: "hours"; value: string } |
  { kind: "hoursMinutes"; hours: string; minutes: string };

const withHalf = (whole: number, half: boolean) => (half ? `${whole === 0 ? "" : whole}½` : String(whole));

export function durationParts(totalSeconds: number): DurationParts {
  const seconds = Math.max(0, Math.round(totalSeconds));
  if (seconds < 60) return { kind: "seconds", value: String(seconds) };
  if (seconds >= 3600) {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.round((seconds % 3600) / 60);
    if (minutes === 0) return { kind: "hours", value: String(hours) };
    if (minutes === 60) return { kind: "hours", value: String(hours + 1) };
    return { kind: "hoursMinutes", hours: String(hours), minutes: String(minutes) };
  }
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  if (rest === 0 || rest === 30) return { kind: "minutes", value: withHalf(minutes, rest === 30) };
  return { kind: "minutesSeconds", minutes: String(minutes), seconds: String(rest) };
}

const twoDigits = (value: number) => String(value).padStart(2, "0");

/** A countdown: "09:50", "1:02:03"; seconds are rounded up, so it shows 00:00 only once the time is up */
export function countdownText(ms: number): string {
  const total = Math.ceil(Math.max(0, ms) / 1000);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  return hours > 0 ? `${hours}:${twoDigits(minutes)}:${twoDigits(seconds)}` : `${twoDigits(minutes)}:${twoDigits(seconds)}`;
}

/** Time since something, as on a stopwatch: "0:12", "14:03", "1:02:03" */
export function elapsedClockText(ms: number): string {
  const total = Math.floor(Math.max(0, ms) / 1000);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  return hours > 0 ? `${hours}:${twoDigits(minutes)}:${twoDigits(seconds)}` : `${minutes}:${twoDigits(seconds)}`;
}

/** Whether a range reads with one unit at the end ("10–15 min"): both ends in whole minutes under an hour */
export function isMinuteRange(seconds: number, maxSeconds: number): boolean {
  return seconds % 60 === 0 && maxSeconds % 60 === 0 && maxSeconds < 3600;
}

/** A piece of a step's text: plain, or a time cooking mode offers a timer for */
export interface TextPiece {
  text: string;
  isTime: boolean;
}

/** The text cut at the given places (sorted, not overlapping), so the times can be marked */
export function splitAtTimes(text: string, places: { start?: number; end?: number }[]): TextPiece[] {
  const pieces: TextPiece[] = [];
  let at = 0;
  for (const { start, end } of places) {
    if (start === undefined || end === undefined || start < at || end > text.length || end <= start) continue;
    if (start > at) pieces.push({ text: text.slice(at, start), isTime: false });
    pieces.push({ text: text.slice(start, end), isTime: true });
    at = end;
  }
  if (at < text.length) pieces.push({ text: text.slice(at), isTime: false });
  return pieces;
}
