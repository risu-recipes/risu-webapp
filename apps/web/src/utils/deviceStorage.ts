type Area = "local" | "session";

/** `local` stays on the device, `session` lasts as long as the tab */
const storageOf = (area: Area): Storage => (area === "local" ? window.localStorage : window.sessionStorage);

/**
 * What the app remembers on the device. The browser may refuse all of it (site data blocked) or only the writing (full),
 * and nothing here is worth an error: reading then finds nothing, and writing answers false. Keys are `risu.<name>`.
 */
export function readText(key: string, area: Area = "local"): string | null {
  try {
    return storageOf(area).getItem(key);
  } catch {
    return null;
  }
}

export function writeText(key: string, value: string, area: Area = "local"): boolean {
  try {
    storageOf(area).setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function removeStored(key: string, area: Area = "local"): void {
  try {
    storageOf(area).removeItem(key);
  } catch {
    // Blocked storage holds nothing to remove
  }
}

/** The stored value, or null when there is none or it cannot be read. It may have any shape, so the caller checks it. */
export function readJson(key: string, area: Area = "local"): unknown {
  try {
    return JSON.parse(readText(key, area) ?? "null");
  } catch {
    return null;
  }
}

/** For what is stored by name (a recipe's id, say): everything else than an object counts as nothing stored */
export function readRecord<T>(key: string, area: Area = "local"): Partial<Record<string, T>> {
  const stored = readJson(key, area);
  return typeof stored === "object" && stored !== null && !Array.isArray(stored) ? (stored as Partial<Record<string, T>>) : {};
}

export function writeJson(key: string, value: unknown, area: Area = "local"): boolean {
  return writeText(key, JSON.stringify(value), area);
}

/** The names of everything stored that start with `prefix` */
export function storedKeys(prefix: string): string[] {
  try {
    return Object.keys(storageOf("local")).filter((key) => key.startsWith(prefix));
  } catch {
    return [];
  }
}
