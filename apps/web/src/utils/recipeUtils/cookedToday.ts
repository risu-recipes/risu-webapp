import { localDay } from "../dates/localDay";
import { readRecord, removeStored, writeJson } from "../deviceStorage";

/** The last time each recipe was marked on this device, by recipe id */
const storageKey = "risu.cookedToday";

/** How long the recipe cannot be marked as cooked again from the ⋯ sheet, so tapping twice does not count twice */
const againAfter = 60 * 60 * 1000;

interface Logged {
  /** The entry in the cooking history */
  eventId: string;
  /** ISO time */
  at: string;
}

const read = () => readRecord<Logged>(storageKey);

const isToday = (logged: Logged | undefined, now: Date) => (logged ? localDay(new Date(logged.at)) === localDay(now) : false);
/** A time ahead of now (the device's clock was wrong when it was marked) is not recent */
function isRecent(logged: Logged | undefined, now: Date): boolean {
  const age = logged ? now.getTime() - Date.parse(logged.at) : Number.NaN;
  return age >= 0 && age < againAfter;
}

/** Remembers that the recipe was marked as cooked on this device now; what no longer matters is dropped. */
export function rememberLogged(recipeId: string, eventId: string, now: Date = new Date()) {
  const kept = Object.fromEntries(Object.entries(read()).filter(([, logged]) => isToday(logged, now) || isRecent(logged, now)));
  writeJson(storageKey, { ...kept, [recipeId]: { eventId, at: now.toISOString() } });
}

/** An entry was taken back; when it is not the one marked here last, that one still counts. */
export function forgetLogged(recipeId: string, eventId: string) {
  const { [recipeId]: logged, ...rest } = read();
  if (logged?.eventId === eventId) writeJson(storageKey, rest);
}

/** Forgets it for every recipe; for sign-out */
export function clearCookedToday() {
  removeStored(storageKey);
}

/** Whether the recipe was marked as cooked here on the current local day. */
export function wasLoggedToday(recipeId: string, now: Date = new Date()): boolean {
  return isToday(read()[recipeId], now);
}

/** Whether the recipe was marked as cooked here within the last hour, also just before midnight. */
export function wasLoggedRecently(recipeId: string, now: Date = new Date()): boolean {
  return isRecent(read()[recipeId], now);
}
