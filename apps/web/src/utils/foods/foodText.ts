import type { FoodNameEntry } from "@risu/shared/foods/foodApi";
import { foodLanguageOf } from "@risu/shared/foods/search";
import { intlLocale } from "../../i18n/i18n";

type NamedFood = Pick<FoodNameEntry, "names">;

/** A food's name for a chip: the plural ("Eggs", "Tomatoes") in the language */
export const foodChipName = (food: NamedFood, language: string): string => food.names[foodLanguageOf(language)].plural;

/** A food's name inside a sentence: the plural ("eggs"), lowercase in English (German nouns keep their capital) */
export function foodInText(food: NamedFood, language: string): string {
  const code = foodLanguageOf(language);
  const name = food.names[code].plural;
  return code === "en" ? name.charAt(0).toLowerCase() + name.slice(1) : name;
}

/** The foods of the ids that the list has, in order */
export function foodsOf<T>(byId: ReadonlyMap<string, T> | undefined, ids: readonly string[]): T[] {
  return byId ? ids.flatMap((id) => (byId.has(id) ? [byId.get(id)!] : [])) : [];
}

/** "eggs, spinach, feta": names in a row, as a recipe row lists what it uses */
export const commaList = (names: readonly string[]): string => new Intl.ListFormat(intlLocale(), { type: "unit", style: "short" }).format(names);

/** "salt, pepper and oil" */
export const andList = (names: readonly string[]): string => new Intl.ListFormat(intlLocale(), { type: "conjunction" }).format(names);

/** The first `shown` names and how many more there are; all of them when only one more would be left */
export function shortened(names: readonly string[], shown = 3): { names: string[]; more: number } {
  if (names.length <= shown + 1) return { names: [...names], more: 0 };
  return { names: names.slice(0, shown), more: names.length - shown };
}
