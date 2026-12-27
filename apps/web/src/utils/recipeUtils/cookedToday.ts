import { localDay } from "../dates/localDay";
import { readRecord, removeStored, writeJson } from "../deviceStorage";

/** The last time each recipe was marked on this device, by recipe id */
const storageKey = "risu.cookedToday";

/** Blocks marking the recipe as cooked again for this long, so tapping twice does not count twice */
const againAfter = 60 * 60 * 1000;

interface Logged {
  eventId: string;
  /** ISO time */
  at: string;
}

const read = () => readRecord<Logged>(storageKey);

const isToday = (logged: Logged | undefined, now: Date) => (logged ? localDay(new Date(logged.at)) === localDay(now) : false);
/** Ahead of now (wrong device clock) is not recent */
function isRecent(logged: Logged | undefined, now: Date): boolean {
  const age = logged ? now.getTime() - Date.parse(logged.at) : Number.NaN;
  return age >= 0 && age < againAfter;
}

export function rememberLogged(recipeId: string, eventId: string, now: Date = new Date()) {
  const kept = Object.fromEntries(Object.entries(read()).filter(([, logged]) => isToday(logged, now) || isRecent(logged, now)));
  writeJson(storageKey, { ...kept, [recipeId]: { eventId, at: now.toISOString() } });
}

/** If it was not the one marked here last, that one still counts */
export function forgetLogged(recipeId: string, eventId: string) {
  const { [recipeId]: logged, ...rest } = read();
  if (logged?.eventId === eventId) writeJson(storageKey, rest);
}

export function clearCookedToday() {
  removeStored(storageKey);
}

export function wasLoggedToday(recipeId: string, now: Date = new Date()): boolean {
  return isToday(read()[recipeId], now);
}

/** Goes by elapsed time, not by date, so it also works across midnight */
export function wasLoggedRecently(recipeId: string, now: Date = new Date()): boolean {
  return isRecent(read()[recipeId], now);
}
