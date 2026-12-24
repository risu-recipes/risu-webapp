import type { CookTimer } from "./cookTimer";
import { readRecord, removeStored, writeJson } from "../deviceStorage";

/** The timers by cooking session: a recipe id, or `shared:<token>` */
const storageKey = "risu.cookTimers";

const isTimer = (value: unknown): value is CookTimer => {
  const timer = value as Partial<CookTimer> | null;
  return typeof timer?.id === "string" && typeof timer.stepId === "string" && typeof timer.seconds === "number" && typeof timer.totalSeconds === "number" && typeof timer.runSeconds === "number" && (typeof timer.endsAt === "number" || typeof timer.pausedLeft === "number");
};

/** The timers of one cooking session, as stored on this device */
export function getCookTimers(sessionKey: string): CookTimer[] {
  const timers = readRecord<CookTimer[]>(storageKey)[sessionKey];
  return Array.isArray(timers) ? timers.filter(isTimer) : [];
}

export function setCookTimers(sessionKey: string, timers: CookTimer[]) {
  const { [sessionKey]: _replaced, ...others } = readRecord<CookTimer[]>(storageKey);
  const stored = timers.length > 0 ? { ...others, [sessionKey]: timers } : others;
  if (Object.keys(stored).length > 0) writeJson(storageKey, stored);
  else removeStored(storageKey);
}

/** Forgets every timer on this device; for sign-out */
export function clearCookTimers() {
  removeStored(storageKey);
}
