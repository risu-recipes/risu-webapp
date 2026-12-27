import { entryMemory } from "./entryMemory";

const memory = entryMemory<number>("risu.listCount");

/** Also keyed by query for paged lists, so going back shows the same items and scroll can restore */
export const rememberedListCount = memory.read;
export const rememberListCount = memory.remember;

/** For sign-out: entries name searches and opened profiles */
export const clearListCounts = memory.clear;
