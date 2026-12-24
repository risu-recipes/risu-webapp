import type { AmbiguousWords, FoodHints, FoodNames, HintClass } from "./foodData";
import type { ByFoodLanguage, FoodLanguage, FoodLanguageCode } from "./foodLanguage";
import type { WordSets } from "./normalize";
import { FRACTION_CHARS, parseUnit } from "../units";
import { namesOf } from "./foodData";
import { foodLanguages } from "./foodLanguage";
import { foodMatchLanguages } from "./languages";
import { coreWords, isIn, keyOf, nameWords, wordSetsOf } from "./normalize";
import { foodLanguageOf, namesIn } from "./search";

/** Goes up whenever the matching rules change, so saved recipes are matched again after an update */
export const matcherVersion = 5;

/** What the matcher needs of a food: its id and its names by language */
export interface MatchableFood {
  id: string;
  names: ByFoodLanguage<FoodNames>;
}

/** A food an ingredient name matched, and which of its names or spellings it was */
export interface FoodMatch {
  foodId: string;
  /** The name or spelling as the food has it ("scallion") */
  spelling: string;
  language: FoodLanguageCode;
}

/** How the ingredient is measured: the amount and unit of its line, which decide what an ambiguous word means */
export interface IngredientLine {
  amount?: number;
  unit?: string;
}

/** A name or spelling a key stands for; `null` for an ambiguous word, which stops the search */
type Entry = { foodId: string; spelling: string } | null;

interface LanguageIndex {
  language: FoodLanguage;
  sets: WordSets;
  entries: Map<string, Entry>;
  /** The names written without spaces ("coconutmilk"), for names typed without them */
  compact: Map<string, Entry>;
  /** What an ambiguous word means for each way of measuring it, by the word's key */
  hints: Map<string, { word: string; meanings: Partial<Record<HintClass, string>> }>;
}

export interface FoodMatcher {
  /**
   * The food the name stands for, or null: careful rather than eager (see `matchIn`). `line` is the ingredient's
   * amount and unit, which decide what an ambiguous word with hints means ("pepper" by the teaspoon, "2 peppers").
   */
  match: (name: string, recipeLanguage?: string, line?: IngredientLine) => Readonly<FoodMatch> | null;
  /** Whether the name mentions one of the food's names or spellings anywhere ("Red onion, chopped" mentions red onion) */
  mentions: (name: string, foodId: string) => boolean;
}

function buildIndex(language: FoodLanguage, names: Iterable<[foodId: string, names: string[]]>, ambiguous: string[], hints: Record<string, Partial<Record<HintClass, string>>>): LanguageIndex {
  const entries = new Map<string, Entry>();
  const compact = new Map<string, Entry>();
  for (const word of ambiguous) {
    entries.set(keyOf(nameWords(word), language), null);
    compact.set(nameWords(word).join(""), null);
  }
  for (const [foodId, spellings] of names) {
    for (const spelling of spellings) {
      const words = nameWords(spelling);
      const key = keyOf(words, language);
      // The first food keeps a name two foods share, and an ambiguous word stays ambiguous
      if (key && !entries.has(key)) entries.set(key, { foodId, spelling });
      const joined = words.join("");
      if (joined && !compact.has(joined)) compact.set(joined, { foodId, spelling });
    }
  }
  const hintIndex = new Map(Object.entries(hints).map(([word, meanings]) => [keyOf(nameWords(word), language), { word, meanings }]));
  return { language, sets: wordSetsOf(language), entries, compact, hints: hintIndex };
}

const spiceUnits = new Set(["pinch", "dash", "splash", "knifeTip", "tsp", "tbsp"]);
const freshUnits = new Set(["bunch", "sprig", "handful"]);
const startsWithNumber = new RegExp(String.raw`^[\d${FRACTION_CHARS}]`);

/**
 * How a line is measured: by the spoon or a pinch, or without an amount ("spice"); by the bunch, sprig or handful
 * ("fresh"); counted, a number without a unit or pieces ("count"). Units written into the name count too ("2 TL
 * Paprika"). Undefined for any other unit, and without a line.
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

/** Looks up a run of words, the last one also in its singular forms (and without a tail word it ends in, "Knoblauchzehen") */
function lookUp(index: LanguageIndex, words: string[], hintClass?: HintClass): Entry | undefined {
  const { language, entries, sets } = index;
  const last = words.at(-1)!;
  const lead = words.slice(0, -1);
  const forms = [last, ...language.singulars(last)];
  for (const tail of sets.tail) {
    if (last.length >= tail.length + 3 && last.endsWith(tail)) forms.push(last.slice(0, -tail.length));
  }
  for (const form of forms) {
    const key = keyOf([...lead, form], language);
    if (!entries.has(key)) continue;
    const entry = entries.get(key)!;
    // An ambiguous word means one food for some ways of measuring it ("pepper" by the teaspoon)
    const hint = entry === null && hintClass ? index.hints.get(key) : undefined;
    const meant = hint && hintClass ? hint.meanings[hintClass] : undefined;
    return meant && hint ? { foodId: meant, spelling: hint.word } : entry;
  }
  return undefined;
}

/** A name typed without its spaces ("coconutmilk", "salmonfilet"); only the whole name, never a part of it */
function compactLookUp(index: LanguageIndex, words: string[]): Entry | undefined {
  const joined = words.join("");
  if (!joined) return undefined;
  for (const form of [joined, ...index.language.singulars(joined)]) {
    if (index.compact.has(form)) return index.compact.get(form);
  }
  return undefined;
}

/**
 * The longest run of words that ends the name (the food is the last noun: "chicken stock" is stock, not chicken). A
 * name may end in a tail word ("garlic cloves"), which is then left out unless the run with it is a name itself. A run
 * must reach back past "and", "or" and "of" ("salt and pepper" is not pepper, "juice of a lemon" not lemon, but
 * "cream of tartar" may be a food), and past the first word that makes a different food ("ground", "dried", "smoked":
 * "shredded coconut" is not coconut). Undefined when no run is known; null when the longest known run is ambiguous.
 */
function endingRun(index: LanguageIndex, words: string[], hintClass?: HintClass): { entry: Entry; start: number } | undefined {
  if (words.length === 0) return undefined;
  const barrier = words.findIndex((word) => index.sets.barrier.has(word));
  // A run keeps the first word that makes a different food ("crushed red pepper" is not red pepper)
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

/** A food found for (part of) a name; `whole` when it took every word that is not an amount, unit or preparation */
interface Found {
  entry: Entry;
  whole: boolean;
}

/** The lists of words between the separators (left out) */
function splitAt(words: string[], isSeparator: (word: string) => boolean): string[][] {
  const parts: string[][] = [[]];
  for (const word of words) {
    if (isSeparator(word)) parts.push([]);
    else parts.at(-1)!.push(word);
  }
  return parts.filter((part) => part.length > 0);
}

/**
 * One name without alternatives: as written first ("crushed tomatoes" may be a food of its own), then without
 * amounts, units and preparation words ("2 red onions finely chopped" is red onion), then without a trailing
 * "light" ("gouda light"), then with its spaces left out ("coconutmilk").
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

/**
 * Names joined by a slash ("marraqueta/bread", "sausages / hotdogs") link only when all the parts that mean
 * something mean the same one food; "salt/pepper" names several and links nothing.
 */
function matchSlashed(index: LanguageIndex, words: string[], hintClass?: HintClass): Found | undefined {
  const segments = splitAt(words, (word) => word === "/");
  if (segments.length <= 1) return segments.length ? matchPart(index, segments[0], hintClass) : undefined;
  const found = segments.map((segment) => matchPart(index, segment, hintClass)).filter((result) => result !== undefined);
  if (found.length === 0) return undefined;
  const meanings = new Set(found.map((result) => result.entry?.foodId ?? null));
  if (meanings.size === 1 && !meanings.has(null)) return { entry: found[0].entry, whole: found.some((result) => result.whole) };
  return { entry: null, whole: false };
}

/**
 * Alternatives ("peanuts or walnuts", "Pinienkerne oder Mandelstifte"): the first one that matches as a whole
 * ("peruvian cheese or goat cheese" is goat cheese), else the first that matches at all.
 */
function matchWords(index: LanguageIndex, words: string[], hintClass?: HintClass): Found | undefined {
  const parts = splitAt(words, (word) => index.sets.alternative.has(word));
  if (parts.length <= 1) return matchSlashed(index, words, hintClass);
  const found = parts.map((part) => matchSlashed(index, part, hintClass));
  const linked = found.filter((result): result is Found => Boolean(result?.entry));
  const chosen = linked.find((result) => result.whole) ?? linked[0];
  if (chosen) return chosen;
  return found.some((result) => result !== undefined) ? { entry: null, whole: false } : undefined;
}

/**
 * The food a name stands for in one language, judged by what comes before a comma ("red onions, chopped") and
 * without parentheses; when that part matches nothing, by the whole name without its commas ("boneless, skinless
 * chicken breast").
 */
function matchIn(index: LanguageIndex, name: string, hintClass?: HintClass): Entry | undefined {
  const found = matchWords(index, nameWords(name), hintClass);
  if (found !== undefined) return found.entry;
  return /[,;:]/.test(name) ? matchWords(index, nameWords(name, { acrossCommas: true }), hintClass)?.entry : undefined;
}

/** Every food named by some run of words in the name, in any language */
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

/** Far more names than a library has; a matcher that saw this many starts over */
const maxRemembered = 20_000;

/**
 * Matches ingredient names to foods. Looks in the recipe's language first and then in the others; a word in
 * `ambiguous` ("pepper") links to nothing, also when another language would know it, unless `hints` say what it
 * means for how the line is measured. A food without names in the recipe's language is last looked for by the name it
 * is shown by there, among that language's words ("Gochujang, fein gehackt" of a food named in English only).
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
  // Many recipes name the same few hundred ingredients, so what was found is remembered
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
    mentions: (name, foodId) => foodsNamedIn(indexes, name).has(foodId),
  };
}
