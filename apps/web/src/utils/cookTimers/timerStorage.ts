import type { CookTimer } from "./cookTimer";

const TimersKey = "CookTimers";

type StoredTimers = Record<string, CookTimer[]>;

const isTimer = (value: unknown): value is CookTimer => {
  const timer = value as Partial<CookTimer> | null;
  return typeof timer?.id === "string" && typeof timer.stepId === "string" && typeof timer.seconds === "number" && typeof timer.totalSeconds === "number" && typeof timer.runSeconds === "number" && (typeof timer.endsAt === "number" || typeof timer.pausedLeft === "number");
};

function readStored(): StoredTimers {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(TimersKey) ?? "{}");
    return stored && typeof stored === "object" && !Array.isArray(stored) ? (stored as StoredTimers) : {};
  } catch {
    return {};
  }
}

/** The timers of one cooking session (a recipe id, or `shared:<token>`), as stored on this device */
export function getCookTimers(sessionKey: string): CookTimer[] {
  const timers = readStored()[sessionKey];
  return Array.isArray(timers) ? timers.filter(isTimer) : [];
}

export function setCookTimers(sessionKey: string, timers: CookTimer[]) {
  const stored = readStored();
  if (timers.length > 0) stored[sessionKey] = timers;
  else delete stored[sessionKey];
  if (Object.keys(stored).length > 0) localStorage.setItem(TimersKey, JSON.stringify(stored));
  else localStorage.removeItem(TimersKey);
}

/** Forgets every timer on this device; for sign-out */
export function clearCookTimers() {
  localStorage.removeItem(TimersKey);
}
