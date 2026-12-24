import type { FoodNameEntry } from "@risu/shared/foods/foodApi";
import { foodMatchLanguages } from "@risu/shared/foods/languages";
import { namesIn, shownLanguageOf } from "@risu/shared/foods/search";
import { intlLocale } from "../../i18n/i18n";

type NamedFood = Pick<FoodNameEntry, "names">;

/** A food's name for a chip: the plural ("Eggs", "Tomatoes") in the language */
export const foodChipName = (food: NamedFood, language: string): string => namesIn(food.names, language).plural;

/** A food's name inside a sentence: the plural ("eggs"), lowercase unless its language writes nouns with a capital ("Eier") */
export function foodInText(food: NamedFood, language: string): string {
  const name = foodChipName(food, language);
  // The language the name is in: the food may not be translated into the one asked for
  const { hasCapitalNouns } = foodMatchLanguages[shownLanguageOf(food.names, language)];
  return hasCapitalNouns ? name : name.charAt(0).toLowerCase() + name.slice(1);
}

/** The foods of the ids that the list has, in order */
export function foodsOf<T>(byId: ReadonlyMap<string, T> | undefined, ids: readonly string[]): T[] {
  return byId ? ids.flatMap((id) => (byId.has(id) ? [byId.get(id)!] : [])) : [];
}

/** "eggs, spinach, feta": names in a row, as a recipe row lists what it uses. Not `Intl.ListFormat`, which puts an "und" before the third in German */
export const commaList = (names: readonly string[]): string => names.join(", ");

/** "salt, pepper and oil" */
export const andList = (names: readonly string[]): string => new Intl.ListFormat(intlLocale(), { type: "conjunction" }).format(names);
