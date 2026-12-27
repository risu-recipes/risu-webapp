import type { FoodLanguage, FoodLanguageCode } from "./foodLanguage";
import { de } from "./de";
import { en } from "./en";

export const foodMatchLanguages: Record<FoodLanguageCode, FoodLanguage> = { en, de };
