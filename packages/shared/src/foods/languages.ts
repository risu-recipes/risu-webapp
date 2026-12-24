import type { FoodLanguage, FoodLanguageCode } from "./foodLanguage";
import { de } from "./de";
import { en } from "./en";

/** How each food language writes ingredient names */
export const foodMatchLanguages: Record<FoodLanguageCode, FoodLanguage> = { en, de };
