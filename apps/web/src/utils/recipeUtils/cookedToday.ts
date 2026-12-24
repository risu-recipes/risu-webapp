const storageKey = "RecipeCookedToday";

/** How long the recipe cannot be marked as cooked again from the ⋯ sheet, so tapping twice does not count twice */
const againAfter = 60 * 60 * 1000;

interface Logged {
  /** The entry in the cooking history */
  eventId: string;
  /** ISO time */
  at: string;
}

/** The last time it was marked on this device, by recipe id */
type Stored = Record<string, Logged>;

/** The local calendar day, e.g. "2026-12-19" (not the UTC day: "today" is the viewer's). */
export function localDay(now: Date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function read(): Stored {
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey) ?? "{}") as Record<string, Logged | string>;
    // Earlier versions kept only a date: which entry it was is not known, so it says nothing
    return Object.fromEntries(Object.entries(stored).filter((entry): entry is [string, Logged] => typeof entry[1] === "object"));
  } catch {
    return {};
  }
}

const isToday = (logged: Logged | undefined, now: Date) => logged !== undefined && localDay(new Date(logged.at)) === localDay(now);
/** A time ahead of now (the device's clock was wrong when it was marked) is not recent */
function isRecent(logged: Logged | undefined, now: Date): boolean {
  const age = logged ? now.getTime() - Date.parse(logged.at) : Number.NaN;
  return age >= 0 && age < againAfter;
}

/** Remembers that the recipe was marked as cooked on this device now; what no longer matters is dropped. */
export function rememberLogged(recipeId: string, eventId: string, now: Date = new Date()) {
  const kept = Object.fromEntries(Object.entries(read()).filter(([, logged]) => isToday(logged, now) || isRecent(logged, now)));
  localStorage.setItem(storageKey, JSON.stringify({ ...kept, [recipeId]: { eventId, at: now.toISOString() } }));
}

/** An entry was taken back; when it is not the one marked here last, that one still counts. */
export function forgetLogged(recipeId: string, eventId: string) {
  const { [recipeId]: logged, ...rest } = read();
  if (logged?.eventId === eventId) localStorage.setItem(storageKey, JSON.stringify(rest));
}

/** Whether the recipe was marked as cooked here on the current local day. */
export function wasLoggedToday(recipeId: string, now: Date = new Date()): boolean {
  return isToday(read()[recipeId], now);
}

/** Whether the recipe was marked as cooked here within the last hour, also just before midnight. */
export function wasLoggedRecently(recipeId: string, now: Date = new Date()): boolean {
  return isRecent(read()[recipeId], now);
}
