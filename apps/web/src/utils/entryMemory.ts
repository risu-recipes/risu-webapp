import { readRecord, removeStored, writeJson } from "./deviceStorage";

const MAX_REMEMBERED = 30;

/**
 * What a page remembers for as long as the tab lives, by the history entry it is on (`entryKey`: the key of the location,
 * with something of the page's own, as every entry made by loading the app has the same key). Going back to the page then
 * shows the same as before. Without storage a page starts at its beginning again, which is fine.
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
