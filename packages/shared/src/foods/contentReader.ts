import type { FoodContent } from "./contents";
import type { Entry, LanguageIndex } from "./languageIndex";
import { foldText } from "../text";
import { sortContents } from "./contents";
import { compactLookUp, lookUp } from "./languageIndex";
import { foodMatchLanguages } from "./languages";
import { nameWords } from "./normalize";
import { foodLanguageOf } from "./search";

/** A food named by the words from `start` up to `end`. No id for a word with several meanings */
interface Run {
  start: number;
  end: number;
  foodId?: string;
  contents: readonly FoodContent[];
}

/** The words between two "or" or "and": "vegan butter or cream" promises nothing about the cream */
interface Segment {
  runs: Run[];
  leftOut: FoodContent[];
}

/** The food a person chose in place of the one the name was matched to */
export interface ReplacedFood {
  matched: string | undefined;
  chosen: string;
}

export type ContentReader = (name: string, recipeLanguage: string | undefined, replaced?: ReplacedFood) => FoodContent[];

/** Shorter names start or end other words by chance */
const minCompoundPart = 4;

const clausesOf = (name: string) => name.split(/[,;:()[\]]/).map((clause) => nameWords(clause)).filter((words) => words.length > 0);

const isInside = (inner: Run, outer: Run) => outer.start <= inner.start && inner.end <= outer.end && outer.end - outer.start > inner.end - inner.start;

/** Longest known start and end of a word: "Walnussbrot" is made of walnut and bread */
function compoundParts(index: LanguageIndex, word: string, skipped: Set<string>): string[] {
  const foodOf = (part: string) => (skipped.has(part) ? undefined : lookUp(index, [part])?.foodId);
  const lengths = Array.from({ length: Math.max(0, word.length - minCompoundPart) }, (_, cut) => word.length - 1 - cut);
  const first = (partOf: (length: number) => string) => {
    const length = lengths.find((candidate) => foodOf(partOf(candidate)));
    return length === undefined ? [] : [foodOf(partOf(length))!];
  };
  return [...first((length) => word.slice(0, length)), ...first((length) => word.slice(-length))];
}

/**
 * Says what an ingredient contains by every food its text names, in any language, where the matcher settles for
 * the one that fits best: "walnut bread" is bread and walnuts. A longer name wins over those inside it, so
 * coconut milk is not milk. Words no food explains count as containing nothing.
 */
export function createContentReader(indexes: readonly LanguageIndex[], containsOf: (foodId: string) => readonly FoodContent[] | null): ContentReader {
  const languages = indexes.map((index) => index.language);
  const separators = new Set(["/", ...languages.flatMap((language) => [...language.alternativeWords, ...language.joinWords])]);
  const withoutWords = new Set(languages.flatMap((language) => language.withoutWords));
  const promises = languages.flatMap(({ freeFromWords, modifierStem }) => Object.entries(freeFromWords).map(([phrase, contents]) => ({ phrase, contents, modifierStem })));

  /** A word with several meanings contains what they all do: "Sellerie" is celery either way */
  const contentsOf = (index: LanguageIndex, key: string, entry: Entry): readonly FoodContent[] => {
    if (entry) return containsOf(entry.foodId) ?? [];
    const [first = [], ...others] = Object.values(index.hints.get(key)?.meanings ?? {}).map((foodId) => containsOf(foodId) ?? []);
    return first.filter((content) => others.every((contents) => contents.includes(content)));
  };

  const runsIn = (words: string[], skipped: Set<string>): Run[] => {
    const runs: Run[] = [];
    for (const index of indexes) {
      for (let start = 0; start < words.length; start += 1) {
        for (let end = start + 1; end <= words.length; end += 1) {
          const part = words.slice(start, end);
          if (part.length === 1 && skipped.has(part[0])) continue;
          let entry = lookUp(index, part);
          if (entry === undefined && part.length === 1) entry = compactLookUp(index, part);
          if (entry !== undefined) runs.push({ start, end, foodId: entry?.foodId, contents: contentsOf(index, part.join(" "), entry) });
        }
      }
    }
    const longest = runs.filter((run) => !runs.some((other) => isInside(run, other)));
    const compounds = words.flatMap((word, start) => {
      if (skipped.has(word) || longest.some((run) => run.start <= start && start < run.end)) return [];
      return indexes.filter((index) => index.language.hasCompounds).flatMap((index) => compoundParts(index, word, skipped)).map((foodId) => ({ start, end: start + 1, foodId, contents: containsOf(foodId) ?? [] }));
    });
    return [...longest, ...compounds];
  };

  const promisedIn = (words: string[]): FoodContent[] =>
    promises.flatMap(({ phrase, contents, modifierStem }) => (` ${words.map(modifierStem).join(" ")} `.includes(` ${phrase} `) || words.includes(phrase.replace(" ", "")) ? contents : []));

  const segmentsOf = (words: string[], skipped: Set<string>): Segment[] => {
    const runs = runsIn(words, skipped);
    const starts = [0, ...words.flatMap((word, position) => (separators.has(word) ? [position + 1] : []))];
    return starts.map((start, position) => {
      const end = starts[position + 1] ?? words.length;
      const own = runs.filter((run) => run.start >= start && run.start < end);
      const without = words.findIndex((word, at) => at >= start && at < end && withoutWords.has(word));
      const isLeftOut = (run: Run) => without !== -1 && run.start > without;
      return { runs: own.filter((run) => !isLeftOut(run)), leftOut: [...promisedIn(words.slice(start, end)), ...own.filter(isLeftOut).flatMap((run) => run.contents)] };
    });
  };

  return (name, recipeLanguage, replaced) => {
    const skipped = new Set(foodMatchLanguages[foodLanguageOf(recipeLanguage)].falseFriends.map(foldText));
    const segments: Segment[] = [];
    for (const words of clausesOf(name)) {
      const found = segmentsOf(words, skipped);
      // "butter (vegan)"
      if (found.every((segment) => segment.runs.length === 0)) {
        for (const segment of segments) segment.leftOut.push(...found.flatMap(({ leftOut }) => leftOut));
      }
      segments.push(...found);
    }
    if (replaced) {
      const chosen = { contents: containsOf(replaced.chosen) ?? [], foodId: replaced.chosen };
      const isMatched = (run: Run) => run.foodId !== undefined && run.foodId === replaced.matched;
      if (!segments.some((segment) => segment.runs.some(isMatched))) segments.push({ runs: [{ start: 0, end: 0, ...chosen }], leftOut: [] });
      for (const segment of segments) segment.runs = segment.runs.map((run) => (isMatched(run) ? { ...run, ...chosen } : run));
    }
    return sortContents(segments.flatMap(({ runs, leftOut }) => runs.flatMap((run) => run.contents).filter((content) => !leftOut.includes(content))));
  };
}
