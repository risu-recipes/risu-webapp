import type { ByFoodLanguage, FoodLanguageCode } from "./foodLanguage";
import type { MatchableFood } from "./matcher";
import { foldText } from "../text";
import { namesOf } from "./foodData";
import { fallbackFoodLanguage, foodLanguages } from "./foodLanguage";
import { nameWords } from "./normalize";

/** Itself if foods have names in it, else English */
export function foodLanguageOf(language: string | undefined): FoodLanguageCode {
  const base = language?.split("-")[0].toLowerCase();
  return foodLanguages.find((code) => code === base) ?? fallbackFoodLanguage;
}

/** Asked, else English, else the first with a name */
export function shownLanguageOf(names: ByFoodLanguage<unknown>, language: string | undefined): FoodLanguageCode {
  return [foodLanguageOf(language), fallbackFoodLanguage, ...foodLanguages].find((code) => names[code] !== undefined) ?? fallbackFoodLanguage;
}

/**
 * A food that is not translated borrows a name (see `shownLanguageOf`); matching uses borrowed names only as a
 * last resort
 */
export const namesIn = <T>(names: ByFoodLanguage<T>, language: string | undefined): T => names[shownLanguageOf(names, language)]!;

export const mapNames = <T, U>(names: ByFoodLanguage<T>, change: (names: T) => U): ByFoodLanguage<U> =>
  Object.fromEntries(foodLanguages.flatMap((language) => (names[language] === undefined ? [] : [[language, change(names[language])]])));

export const foodNameIn = (food: { names: ByFoodLanguage<{ name: string }> }, language: string | undefined): string => namesIn(food.names, language).name;

/** TheMealDB ingredient name: `image`, else English name */
export const foodPictureName = (food: Pick<MatchableFood, "names"> & { image?: string | null }): string => food.image ?? foodNameIn(food, fallbackFoodLanguage);

export interface FoodSuggestion<T extends MatchableFood> {
  food: T;
  /** Set when the text matched another name or spelling than the shown one */
  alsoKnownAs?: string;
}

const startsWithWord = (text: string, query: string) => text.startsWith(query) || text.includes(` ${query}`);

/** The first two entries of `namesOf` are the name and the plural */
const shownNames = 2;

interface FoldedName {
  text: string;
  folded: string;
}

interface FoldedNames {
  /** In `namesOf` order */
  byLanguage: ByFoodLanguage<FoldedName[]>;
  every: string[];
}

/** Folding is slow, so cached per food object */
const foldedCache = new WeakMap<MatchableFood, FoldedNames>();

function foldedNamesOf(food: MatchableFood): FoldedNames {
  const cached = foldedCache.get(food);
  if (cached) return cached;
  const byLanguage: FoldedNames["byLanguage"] = {};
  for (const language of foodLanguages) {
    if (food.names[language]) byLanguage[language] = namesOf(food.names[language]).map((text) => ({ text, folded: foldText(text) }));
  }
  const folded = { byLanguage, every: [...new Set(Object.values(byLanguage).flatMap((names) => names.map((name) => name.folded)))] };
  foldedCache.set(food, folded);
  return folded;
}

export const foldedFoodNames = (food: MatchableFood): readonly string[] => foldedNamesOf(food).every;

/** The name and plural the food is shown by are skipped */
function findOtherName({ byLanguage }: FoldedNames, shown: FoodLanguageCode, fits: (folded: string) => boolean): string | undefined {
  for (const language of foodLanguages) {
    const names = language === shown ? byLanguage[language]?.slice(shownNames) : byLanguage[language];
    const found = names?.find(({ folded }) => fits(folded));
    if (found) return found.text;
  }
  return undefined;
}

/** Lower is better: name starts (0), word starts (1), name contains (2), other name starts (3) or contains (4) */
function rank(food: MatchableFood, query: string, language: string | undefined): { tier: number; alsoKnownAs?: string } | undefined {
  const names = foldedNamesOf(food);
  const shownLanguage = shownLanguageOf(food.names, language);
  const shown = names.byLanguage[shownLanguage]!.slice(0, shownNames).map((name) => name.folded);
  if (shown.some((text) => text.startsWith(query))) return { tier: 0 };
  if (shown.some((text) => startsWithWord(text, query))) return { tier: 1 };
  if (shown.some((text) => text.includes(query))) return { tier: 2 };
  const starting = findOtherName(names, shownLanguage, (folded) => startsWithWord(folded, query));
  if (starting !== undefined) return { tier: 3, alsoKnownAs: starting };
  const containing = findOtherName(names, shownLanguage, (folded) => folded.includes(query));
  return containing === undefined ? undefined : { tier: 4, alsoKnownAs: containing };
}

/** Returns `{}` when a shown name contains the query, else the other name that does */
export function nameContaining(food: MatchableFood, query: string, language: string | undefined): { alsoKnownAs?: string } | undefined {
  const found = rank(food, query, language);
  return found && (found.alsoKnownAs === undefined ? {} : { alsoKnownAs: found.alsoKnownAs });
}

/** Longest name contained in the text, for suggestions when search finds none */
export function foodNamedInside<T extends MatchableFood>(foods: T[], text: string, minLength = 4): T | undefined {
  const folded = foldText(text);
  let found: T | undefined;
  let longest = minLength - 1;
  for (const food of foods) {
    for (const name of foldedFoodNames(food)) {
      if (name.length > longest && folded.includes(name)) {
        longest = name.length;
        found = food;
      }
    }
  }
  return found;
}

/** One shared: `localeCompare` builds one per call, slow with many foods */
const collator = new Intl.Collator();

/** Best fit first, then most used, then shortest */
export function searchFoods<T extends MatchableFood>(foods: T[], text: string, options: { language?: string; limit?: number; usesOf?: (food: T) => number } = {}): FoodSuggestion<T>[] {
  const query = foldText(text).trim().replace(/\s+/g, " ");
  if (!query) return [];
  const { language } = options;
  const usesOf = options.usesOf ?? (() => 0);
  const ranked = foods.flatMap((food) => {
    const found = rank(food, query, language);
    return found ? [{ food, ...found, uses: usesOf(food), name: foodNameIn(food, language) }] : [];
  });
  ranked.sort((a, b) => a.tier - b.tier || b.uses - a.uses || a.name.length - b.name.length || collator.compare(a.name, b.name));
  return ranked.slice(0, options.limit ?? ranked.length).map(({ food, alsoKnownAs }) => (alsoKnownAs ? { food, alsoKnownAs } : { food }));
}

/** Searches the whole name, then each word from the last (mostly the noun) */
export function searchNameAndWords<T extends MatchableFood>(foods: T[], name: string, options: { language?: string; limit: number; usesOf?: (food: T) => number }): FoodSuggestion<T>[] {
  const found = new Map<string, FoodSuggestion<T>>();
  for (const text of [name, ...nameWords(name).reverse()]) {
    for (const suggestion of searchFoods(foods, text, options)) {
      if (!found.has(suggestion.food.id)) found.set(suggestion.food.id, suggestion);
    }
    if (found.size >= options.limit) break;
  }
  return [...found.values()].slice(0, options.limit);
}

/** Never loses typed text: completes only if every typed word starts a name word, in order */
export function textAfterPick(typed: string, picked: string): string {
  const typedWords = foldText(typed).split(/\s+/).filter(Boolean);
  const pickedWords = foldText(picked).split(/[\s-]+/).filter(Boolean);
  let at = 0;
  for (const word of typedWords) {
    while (at < pickedWords.length && !pickedWords[at].startsWith(word)) at += 1;
    if (at === pickedWords.length) return typed;
    at += 1;
  }
  if (typedWords.length === 0) return typed;
  return picked.charAt(0).toUpperCase() + picked.slice(1);
}
