import type { DurationLanguage } from "./durationLanguage";
import { de } from "./de";
import { en } from "./en";

/** Every language durations are found in. A new language is one file like `en.ts` and one entry here. */
export const durationLanguages: DurationLanguage[] = [en, de];
