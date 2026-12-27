import { readRecord, removeStored, writeJson } from "./deviceStorage";

const MAX_REMEMBERED = 30;

/**
 * `entryKey` needs a part of the page's own, as every entry made by loading the app has the same location key.
 * Without storage a page starts at its beginning.
 */
export function entryMemory<T>(storageKey: string) {
  const readAll = () => readRecord<T>(storageKey, "session");
  return {
    read: (entryKey: string): T | undefined => readAll()[entryKey],
    remember: (entryKey: string, value: T): void => {
      const entries = Object.entries({ ...readAll(), [entryKey]: value });
      writeJson(storageKey, Object.fromEntries(entries.slice(-MAX_REMEMBERED)), "session");
    },
    clear: () => removeStored(storageKey, "session"),
  };
}
