import type { AmbiguousWords, FoodHints, FoodNames, HintClass } from "./foodData";
import type { ByFoodLanguage, FoodLanguageCode } from "./foodLanguage";
import type { Entry, LanguageIndex } from "./languageIndex";
import { FRACTION_CHARS, parseUnit } from "../units";
import { namesOf } from "./foodData";
import { foodLanguages } from "./foodLanguage";
import { buildIndex, compactLookUp, lookUp } from "./languageIndex";
import { foodMatchLanguages } from "./languages";
import { coreWords, isIn, nameWords } from "./normalize";
import { foodLanguageOf, namesIn } from "./search";

/** Bump when matching rules change, so saved recipes are rematched */
export const matcherVersion = 5;

export interface MatchableFood {
  id: string;
  names: ByFoodLanguage<FoodNames>;
}

export interface FoodMatch {
  foodId: string;
  /** The food's own name or spelling that matched ("scallion") */
  spelling: string;
  language: FoodLanguageCode;
}

export interface IngredientLine {
  amount?: number;
  unit?: string;
}

export interface FoodMatcher {
  /**
   * Returns null when unsure (see `matchIn`). `line` decides what an ambiguous word means ("pepper" by the
   * teaspoon, "2 peppers").
   */
  match: (name: string, recipeLanguage?: string, line?: IngredientLine) => Readonly<FoodMatch> | null;
  /** Whether one of the food's names or spellings appears anywhere in the name */
  mentions: (name: string, foodId: string) => boolean;
  /** One per language, for `createContentReader` */
  indexes: readonly LanguageIndex[];
}

const spiceUnits = new Set(["pinch", "dash", "splash", "knifeTip", "tsp", "tbsp"]);
const freshUnits = new Set(["bunch", "sprig", "handful"]);
const startsWithNumber = new RegExp(String.raw`^[\d${FRACTION_CHARS}]`);

/**
 * "spice" is by the spoon or pinch, or without an amount; "fresh" by the bunch, sprig or handful; "count" a bare
 * number or pieces. Units inside the name count too.
 */
export function lineClass(name: string, line: IngredientLine | undefined): HintClass | undefined {
  if (!line) return undefined;
  let amount = line.amount ?? 0;
  let unitText = line.unit?.trim() ?? "";
  const tokens = name.trim().split(/\s+/);
  if (startsWithNumber.test(tokens[0] ?? "")) {
    amount ||= 1;
    if (!unitText && tokens.length > 2 && parseUnit(tokens[1])) unitText = tokens[1];
  } else if (!unitText && tokens.length > 1 && parseUnit(tokens[0])) {
    unitText = tokens[0];
  }
  if (unitText) {
    const unit = parseUnit(unitText);
    if (unit && spiceUnits.has(unit)) return "spice";
    if (unit && freshUnits.has(unit)) return "fresh";
    return unit === "piece" ? "count" : undefined;
  }
  return amount > 0 ? "count" : "spice";
}

/**
 * The longest known run of words at the end of the name, which must include any "and", "or", "of" or word that
 * makes a different food ("shredded coconut" is not coconut). Undefined when none is known, null when it is
 * ambiguous.
 */
function endingRun(index: LanguageIndex, words: string[], hintClass?: HintClass): { entry: Entry; start: number } | undefined {
  if (words.length === 0) return undefined;
  const barrier = words.findIndex((word) => index.sets.barrier.has(word));
  const kept = words.findIndex((word) => isIn(index.sets.kept, word, index.language));
  const latestStart = Math.min(barrier === -1 ? words.length - 1 : barrier - 1, kept === -1 ? words.length - 1 : kept);
  const endsInTail = words.length > 1 && index.sets.tail.has(words.at(-1)!);
  for (let start = 0; start <= latestStart; start += 1) {
    if (endsInTail && start === words.length - 1) break;
    const found = lookUp(index, words.slice(start), hintClass);
    if (found !== undefined) return { entry: found, start };
  }
  return endsInTail ? endingRun(index, words.slice(0, -1), hintClass) : undefined;
}

/** `whole` is true when the food took every word that is not an amount, unit or preparation */
interface Found {
  entry: Entry;
  whole: boolean;
}

function splitAt(words: string[], isSeparator: (word: string) => boolean): string[][] {
  const parts: string[][] = [[]];
  for (const word of words) {
    if (isSeparator(word)) parts.push([]);
    else parts.at(-1)!.push(word);
  }
  return parts.filter((part) => part.length > 0);
}

/**
 * Tries the name as written first ("crushed tomatoes" may be its own food), then without amounts, units and
 * preparation, then without a trailing "light", then without its spaces
 */
function matchPart(index: LanguageIndex, words: string[], hintClass?: HintClass): Found | undefined {
  const core = coreWords(words, index.language, index.sets);
  const asWritten = endingRun(index, words, hintClass);
  const fromCore = endingRun(index, core, hintClass);
  if (asWritten) return { entry: asWritten.entry, whole: asWritten.start === 0 || (fromCore?.start === 0 && fromCore.entry?.foodId === asWritten.entry?.foodId) };
  if (fromCore) return { entry: fromCore.entry, whole: fromCore.start === 0 };
  if (core.length > 1 && index.sets.trailingFiller.has(core.at(-1)!)) {
    const lighter = matchPart(index, core.slice(0, -1), hintClass);
    if (lighter) return lighter;
  }
  for (const list of [core, words]) {
    const entry = compactLookUp(index, list);
    if (entry !== undefined) return { entry, whole: true };
  }
  return undefined;
}

/** Slashed names link only if all meaningful parts are the same food */
function matchSlashed(index: LanguageIndex, words: string[], hintClass?: HintClass): Found | undefined {
  const segments = splitAt(words, (word) => word === "/");
  if (segments.length <= 1) return segments.length ? matchPart(index, segments[0], hintClass) : undefined;
  const found = segments.map((segment) => matchPart(index, segment, hintClass)).filter((result) => result !== undefined);
  if (found.length === 0) return undefined;
  const meanings = new Set(found.map((result) => result.entry?.foodId ?? null));
  if (meanings.size === 1 && !meanings.has(null)) return { entry: found[0].entry, whole: found.some((result) => result.whole) };
  return { entry: null, whole: false };
}

/** First alternative matching as a whole ("peruvian cheese or goat cheese"), else first that matches */
function matchWords(index: LanguageIndex, words: string[], hintClass?: HintClass): Found | undefined {
  const parts = splitAt(words, (word) => index.sets.alternative.has(word));
  if (parts.length <= 1) return matchSlashed(index, words, hintClass);
  const found = parts.map((part) => matchSlashed(index, part, hintClass));
  const linked = found.filter((result): result is Found => Boolean(result?.entry));
  const chosen = linked.find((result) => result.whole) ?? linked[0];
  if (chosen) return chosen;
  return found.some((result) => result !== undefined) ? { entry: null, whole: false } : undefined;
}

/** Judged by the part before a comma, without parentheses; else by the whole name without commas */
function matchIn(index: LanguageIndex, name: string, hintClass?: HintClass): Entry | undefined {
  const found = matchWords(index, nameWords(name), hintClass);
  if (found !== undefined) return found.entry;
  return /[,;:]/.test(name) ? matchWords(index, nameWords(name, { acrossCommas: true }), hintClass)?.entry : undefined;
}

/** Looks at every run of words in the name, in every language */
function foodsNamedIn(indexes: LanguageIndex[], name: string): Set<string> {
  const found = new Set<string>();
  for (const index of indexes) {
    const words = nameWords(name);
    for (const list of [words, coreWords(words, index.language, index.sets)]) {
      for (let start = 0; start < list.length; start += 1) {
        for (let end = start + 1; end <= list.length; end += 1) {
          const entry = lookUp(index, list.slice(start, end));
          if (entry) found.add(entry.foodId);
        }
      }
    }
  }
  return found;
}

/** Cache cap, far above a library's names; then it starts over */
const maxRemembered = 20_000;

/**
 * Tries the recipe's language first, then the others. An `ambiguous` word links to nothing in any language
 * unless `hints` apply. Last, a food without a name in the recipe's language is tried by the name shown there.
 */
export function createFoodMatcher(foods: MatchableFood[], ambiguous: AmbiguousWords = {}, hints: FoodHints = {}): FoodMatcher {
  const indexFor = (code: FoodLanguageCode, names: [foodId: string, names: string[]][]) => buildIndex(foodMatchLanguages[code], names, ambiguous[code] ?? [], hints[code] ?? {});
  const indexes = foodLanguages.map((code) => indexFor(code, foods.map((food) => [food.id, namesOf(food.names[code])])));
  const shownIndexes = foodLanguages.map((code) => indexFor(code, foods.filter((food) => !food.names[code]).map((food) => [food.id, namesOf(namesIn(food.names, code))])));
  const find = (name: string, preferred: FoodLanguageCode, hintClass: HintClass | undefined): FoodMatch | null => {
    const ordered = [...indexes].sort((a, b) => Number(b.language.code === preferred) - Number(a.language.code === preferred));
    ordered.push(...shownIndexes.filter((index) => index.language.code === preferred));
    for (const index of ordered) {
      const entry = matchIn(index, name, hintClass);
      if (entry === null) return null;
      if (entry) return { ...entry, language: index.language.code };
    }
    return null;
  };
  // Names repeat a lot, so results are cached
  const remembered = new Map<string, FoodMatch | null>();
  return {
    match(name, recipeLanguage, line) {
      const preferred = foodLanguageOf(recipeLanguage);
      const hintClass = lineClass(name, line);
      const key = `${preferred}|${hintClass ?? ""}|${name}`;
      let match = remembered.get(key);
      if (match === undefined) {
        match = find(name, preferred, hintClass);
        if (remembered.size >= maxRemembered) remembered.clear();
        remembered.set(key, match);
      }
      return match;
    },
    indexes,
    mentions: (name, foodId) => foodsNamedIn(indexes, name).has(foodId),
  };
}
