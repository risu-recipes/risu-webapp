import type { FoodNameEntry } from "@risu/shared/foods/foodApi";
import { foodMatchLanguages } from "@risu/shared/foods/languages";
import { namesIn, shownLanguageOf } from "@risu/shared/foods/search";

type NamedFood = Pick<FoodNameEntry, "names">;

export const foodChipName = (food: NamedFood, language: string): string => namesIn(food.names, language).plural;

/** Plural, lowercase unless the language capitalizes nouns ("Eier") */
export function foodInText(food: NamedFood, language: string): string {
  const name = foodChipName(food, language);
  // The language the name is in: the food may not be translated into the one asked for
  const { hasCapitalNouns } = foodMatchLanguages[shownLanguageOf(food.names, language)];
  return hasCapitalNouns ? name : name.charAt(0).toLowerCase() + name.slice(1);
}

export function foodsOf<T>(byId: ReadonlyMap<string, T> | undefined, ids: readonly string[]): T[] {
  return byId ? ids.flatMap((id) => (byId.has(id) ? [byId.get(id)!] : [])) : [];
}
