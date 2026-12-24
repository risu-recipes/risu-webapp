import type { ApiErrorIssue } from "@risu/shared/errors";
import type { FoodNames } from "@risu/shared/foods/foodData";
import type { ByFoodLanguage, FoodLanguageCode } from "@risu/shared/foods/foodLanguage";
import { foodLanguages } from "@risu/shared/foods/foodLanguage";
import { sameFoodName } from "@risu/shared/foods/normalize";
import { compareNames } from "@/utils/compareNames";

/** What is wrong with a food's names in one language, and at which field */
export interface NameError {
  field: keyof FoodNames;
  message: string;
}

export const emptyNames = (): FoodNames => ({ name: "", plural: "", spellings: [] });

/** The names as the API takes them: trimmed, without empty spellings, and without a plural equal to the name, so the server keeps them in step */
export function tidyNames({ name: typedName, plural: typedPlural, spellings }: FoodNames): FoodNames {
  const name = typedName.trim();
  const plural = typedPlural.trim();
  return { name, plural: plural === name ? "" : plural, spellings: spellings.map((spelling) => spelling.trim()).filter(Boolean) };
}

function isEmpty(names: FoodNames): boolean {
  const { name, plural, spellings } = tidyNames(names);
  return !name && !plural && spellings.length === 0;
}

/** A plural or spellings, but no name to go with them */
export const lacksName = (names: FoodNames): boolean => !isEmpty(names) && names.name.trim() === "";

export const hasName = (names: ByFoodLanguage<FoodNames>): boolean => foodLanguages.some((language) => names[language]?.name.trim());

/** The names with those of one language changed; emptied, the language is left out: the food is not translated into it */
export function withNames(names: ByFoodLanguage<FoodNames>, language: FoodLanguageCode, own: FoodNames): ByFoodLanguage<FoodNames> {
  const { [language]: _old, ...others } = names;
  return isEmpty(own) ? others : { ...others, [language]: own };
}

/** The app language, then the languages the food has a name in, then the others, both by what they are called */
export function languageOrder(names: ByFoodLanguage<FoodNames>, language: FoodLanguageCode, nameOf: (code: string) => string): FoodLanguageCode[] {
  const others = foodLanguages.filter((code) => code !== language).sort((a, b) => compareNames(nameOf(a), nameOf(b)));
  return [language, ...others.filter((code) => names[code]), ...others.filter((code) => !names[code])];
}

/** What a language's row says: the name with the plural when that differs ("Onion, Onions"), and how many spellings there are besides */
export function namesSummary(names: FoodNames): { shown: string; more: number } {
  const { name, plural, spellings } = tidyNames(names);
  return { shown: [name, plural].filter(Boolean).join(", "), more: spellings.length };
}

/** The names a `food_name_taken` answer is about, the first of each language: its `issues` point into the names that were sent */
export function takenNames(issues: ApiErrorIssue[], sent: ByFoodLanguage<FoodNames>): ByFoodLanguage<{ field: keyof FoodNames; name: string }> {
  const taken: ByFoodLanguage<{ field: keyof FoodNames; name: string }> = {};
  for (const { path: [, code, field, index] } of issues) {
    const language = foodLanguages.find((known) => known === code);
    const own = language && sent[language];
    if (!language || !own || taken[language]) continue;
    if (field === "spellings") taken[language] = { field, name: own.spellings[Number(index)] ?? "" };
    else taken[language] = field === "plural" && own.plural ? { field, name: own.plural } : { field: "name", name: own.name };
  }
  return taken;
}

/** The spellings with one more, unless it is empty or already there (as the server compares names: case, accents and spaces aside) */
export function withSpelling(spellings: string[], spelling: string): string[] {
  const text = spelling.trim();
  if (!text || spellings.some((other) => sameFoodName(other, text))) return spellings;
  return [...spellings, text];
}
