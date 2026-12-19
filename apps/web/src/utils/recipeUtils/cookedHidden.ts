const storageKey = "RecipeCookedToday";

type Stored = Record<string, string>;

/** The local calendar day, e.g. "2026-12-19" (not the UTC day: "today" is the viewer's). */
export function localDay(now: Date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function read(): Stored {
  try {
    return JSON.parse(localStorage.getItem(storageKey) ?? "{}") as Stored;
  } catch {
    return {};
  }
}

/** Remembers that the "Cooked it" button was pressed for the recipe today; older days are dropped. */
export function hideCookedButton(recipeId: string, now: Date = new Date()) {
  const today = localDay(now);
  const kept = Object.fromEntries(Object.entries(read()).filter(([, day]) => day === today));
  localStorage.setItem(storageKey, JSON.stringify({ ...kept, [recipeId]: today }));
}

/** Shows the button again (the entry was taken back). */
export function showCookedButton(recipeId: string) {
  const { [recipeId]: _removed, ...rest } = read();
  localStorage.setItem(storageKey, JSON.stringify(rest));
}

/** Whether the button was pressed for the recipe on the current local day. */
export function isCookedButtonHidden(recipeId: string, now: Date = new Date()): boolean {
  return read()[recipeId] === localDay(now);
}
