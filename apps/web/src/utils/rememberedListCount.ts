import { entryMemory } from "./entryMemory";

const memory = entryMemory<number>("risu.listCount");

/**
 * How many items a list showed, by the history entry it is on (with the query for a list read page by page), so going
 * back to the page after opening an item deep in the list shows the same items again and the scroll position can be restored.
 */
export const rememberedListCount = memory.read;
export const rememberListCount = memory.remember;

/** For sign-out: the entries name what was searched for and whose profiles were opened */
export const clearListCounts = memory.clear;
