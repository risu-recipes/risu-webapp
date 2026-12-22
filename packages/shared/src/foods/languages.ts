import type { FoodLanguage } from "./foodLanguage";
import { de } from "./de";
import { en } from "./en";

/** Every language ingredient names are matched in. A new language is one file like `en.ts`, one entry here and its names in the food data. */
export const foodMatchLanguages: FoodLanguage[] = [en, de];
