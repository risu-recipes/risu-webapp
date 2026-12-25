import { readRecord, removeStored, writeJson } from "./deviceStorage";

const STORAGE_KEY = "risu.listCount";
const MAX_REMEMBERED = 30;

const readRemembered = () => readRecord<number>(STORAGE_KEY, "session");

/**
 * How many items a list showed, by the history entry it is on (`entryKey`, the key of the location, with the query for
 * a list read page by page), so going back to the page after opening an item deep in the list shows the same items again
 * and the scroll position can be restored. Without storage a list starts at its beginning again, which is fine.
 */
export const rememberedListCount = (entryKey: string): number | undefined => readRemembered()[entryKey];

export function rememberListCount(entryKey: string, count: number) {
  const entries = Object.entries({ ...readRemembered(), [entryKey]: count });
  writeJson(STORAGE_KEY, Object.fromEntries(entries.slice(-MAX_REMEMBERED)), "session");
}

/** For sign-out: the entries name what was searched for and whose profiles were opened */
export const clearListCounts = () => removeStored(STORAGE_KEY, "session");
