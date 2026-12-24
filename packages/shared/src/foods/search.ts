import type { ByFoodLanguage, FoodLanguageCode } from "./foodLanguage";
import type { MatchableFood } from "./matcher";
import { foldText } from "../text";
import { namesOf } from "./foodData";
import { fallbackFoodLanguage, foodLanguages } from "./foodLanguage";
import { nameWords } from "./normalize";

/** The food language of a recipe or app language: itself when foods have names in it, else English */
export function foodLanguageOf(language: string | undefined): FoodLanguageCode {
  const base = language?.split("-")[0].toLowerCase();
  return foodLanguages.find((code) => code === base) ?? fallbackFoodLanguage;
}

/** The language a food is shown in: the one asked for when it has a name there, else English, else the first that has one */
export function shownLanguageOf(names: ByFoodLanguage<unknown>, language: string | undefined): FoodLanguageCode {
  return [foodLanguageOf(language), fallbackFoodLanguage, ...foodLanguages].find((code) => names[code] !== undefined) ?? fallbackFoodLanguage;
}

/** What a food is called in a language, borrowed from another when it is not translated (see `shownLanguageOf`): for showing, and for matching only when nothing else fits */
export const namesIn = <T>(names: ByFoodLanguage<T>, language: string | undefined): T => names[shownLanguageOf(names, language)]!;

/** The same languages with something made of each one's names ("only the name and plural") */
export const mapNames = <T, U>(names: ByFoodLanguage<T>, change: (names: T) => U): ByFoodLanguage<U> =>
  Object.fromEntries(foodLanguages.flatMap((language) => (names[language] === undefined ? [] : [[language, change(names[language])]])));

/** The name a food is shown by in a language */
export const foodNameIn = (food: { names: ByFoodLanguage<{ name: string }> }, language: string | undefined): string => namesIn(food.names, language).name;

/** The name a food's picture is looked up by (TheMealDB's ingredient name): its own `image`, else its English name */
export const foodPictureName = (food: Pick<MatchableFood, "names"> & { image?: string | null }): string => food.image ?? foodNameIn(food, fallbackFoodLanguage);

export interface FoodSuggestion<T extends MatchableFood> {
  food: T;
  /** Set when the text matched another name or spelling than the shown one ("also black onion seeds") */
  alsoKnownAs?: string;
}

const startsWithWord = (text: string, query: string) => text.startsWith(query) || text.includes(` ${query}`);

/** A food is shown by the first two of its names (see `namesOf`), the name and the plural */
const shownNames = 2;

interface FoldedName {
  text: string;
  folded: string;
}

/** A food's names folded for searching */
interface FoldedNames {
  /** By language, in the order of `namesOf`: the name, the plural, the other spellings */
  byLanguage: ByFoodLanguage<FoldedName[]>;
  /** Every name, plural and spelling in every language */
  every: string[];
}

/** Folding is slow next to comparing, so every food's names are folded once and kept while the food object lives */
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

/** Every name, plural and spelling of the food in every language, folded (see `foldText`); kept while the food object lives */
export const foldedFoodNames = (food: MatchableFood): readonly string[] => foldedNamesOf(food).every;

/** The first name that fits, other than the name and plural the food is shown by: its spellings, and every name in the other languages */
function findOtherName({ byLanguage }: FoldedNames, shown: FoodLanguageCode, fits: (folded: string) => boolean): string | undefined {
  for (const language of foodLanguages) {
    const names = language === shown ? byLanguage[language]?.slice(shownNames) : byLanguage[language];
    const found = names?.find(({ folded }) => fits(folded));
    if (found) return found.text;
  }
  return undefined;
}

/**
 * How well a food fits what was typed, lower is better: its name starts with it (0), a word of its name does (1), its
 * name contains it (2), another name or spelling starts with it (3) or contains it (4). Undefined: it does not fit.
 */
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

/** Whether a name of the food contains the folded query: `{}` when a name it is shown by does, else the other name that does */
export function nameContaining(food: MatchableFood, query: string, language: string | undefined): { alsoKnownAs?: string } | undefined {
  const found = rank(food, query, language);
  return found && (found.alsoKnownAs === undefined ? {} : { alsoKnownAs: found.alsoKnownAs });
}

/**
 * The food with the longest name or spelling (at least `minLength` letters) that the text contains ("scallions" in
 * "fresh scallions, sliced"), for suggesting a food when the search finds none
 */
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

/** One collator for every search: `localeCompare` builds one per call, which is slow when many foods fit */
const collator = new Intl.Collator();

/**
 * The foods that fit a search, best first: by how well they fit (see `rank`), then the ones recipes use most, then
 * shorter names. `usesOf` gives how often a food is used; `limit` caps the list.
 */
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

/**
 * The foods an ingredient name may mean: the search for the whole name, then for each of its words from the last one
 * (the food is mostly the last noun), each food once and at most `limit` of them
 */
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

/**
 * The text an ingredient name gets when a suggestion is picked. Picking never takes away what was typed: when every
 * typed word is the start of a word of the name, in order ("oni", "red oni" for Red onion), the name is completed;
 * when more was typed, the text stays and only the food is linked.
 */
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
