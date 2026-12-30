import type { FoodContent } from "./contents";
import type { Entry, LanguageIndex } from "./languageIndex";
import { foldText } from "../text";
import { buildIndex, compactLookUp, lookUp } from "./languageIndex";

/** What the words from `start` up to `end` name */
export interface Run {
  start: number;
  end: number;
  /** None for a word with several meanings, and for names that are no foods of the list */
  foodId?: string;
  contents: readonly FoodContent[];
  /** Taken from a part of a word or a general word, not from a food's own name */
  isGuess: boolean;
  /** What the words around it say it does not contain */
  leftOut: readonly FoodContent[];
}

/** Shorter names start or end other words by chance */
const minCompoundPart = 4;

const isInside = (inner: Run, outer: Run) => outer.start <= inner.start && inner.end <= outer.end && outer.end - outer.start > inner.end - inner.start;

const longestName = (index: LanguageIndex) => Math.max(0, ...[...index.entries.keys()].map((key) => key.split(" ").length));

/** Finds everything the words name, in any language. A longer name wins over those inside it: coconut milk is not milk */
export function createRunFinder(indexes: readonly LanguageIndex[], containsOf: (foodId: string) => readonly FoodContent[] | null) {
  const substituteWords = indexes.flatMap(({ language }) => language.substituteWords);
  const readers = indexes.map((index) => {
    const { language } = index;
    const contentsByName = new Map(language.contentNames.flatMap(({ contains, names }) => names.map((name) => [name, contains] as const)));
    const names = buildIndex(language, [...contentsByName.keys()].map((name) => [name, [name]]), [], {});
    const maxWords = Math.max(longestName(index), longestName(names));

    /** A word with several meanings contains what they all do: "Sellerie" is celery either way */
    const contentsOf = (key: string, entry: Entry): readonly FoodContent[] => {
      if (entry) return containsOf(entry.foodId) ?? [];
      const [first = [], ...others] = Object.values(index.hints.get(key)?.meanings ?? {}).map((foodId) => containsOf(foodId) ?? []);
      return first.filter((content) => others.every((contents) => contents.includes(content)));
    };

    const named = (words: string[]): Pick<Run, "foodId" | "contents" | "isGuess"> | undefined => {
      let entry = lookUp(index, words);
      if (entry === undefined && words.length === 1) entry = compactLookUp(index, words);
      const name = entry ? undefined : lookUp(names, words);
      if (name) return { contents: contentsByName.get(name.foodId)!, isGuess: true };
      return entry === undefined ? undefined : { foodId: entry?.foodId, contents: contentsOf(words.join(" "), entry), isGuess: false };
    };

    /** Longest known start and end of a word: "Walnussbrot" is made of walnut and bread */
    const partsOf = (word: string, skipped: ReadonlySet<string>): Pick<Run, "contents" | "leftOut">[] => {
      if (language.substituteWords.some((ending) => word.endsWith(ending))) return [];
      const lengths = Array.from({ length: Math.max(0, word.length - minCompoundPart) }, (_, cut) => word.length - 1 - cut);
      const longest = (partOf: (length: number) => string) => {
        for (const part of lengths.map(partOf)) {
          const found = skipped.has(part) ? undefined : named([part]);
          if (found && (found.foodId || found.isGuess)) return [found.contents];
        }
        return [];
      };
      const leftOut = Object.entries(language.freeFromPrefixes).flatMap(([prefix, contents]) => (word.startsWith(prefix) ? contents : []));
      return [...longest((length) => word.slice(0, length)), ...longest((length) => word.slice(-length))].map((contents) => ({ contents, leftOut }));
    };
    return { language, maxWords, named, partsOf };
  });

  /** `own` is the recipe's language: only its words are taken apart */
  return (words: string[], own: LanguageIndex["language"]): Run[] => {
    const skipped = new Set(own.falseFriends.map(foldText));
    const runs: Run[] = [];
    for (const { maxWords, named } of readers) {
      for (let start = 0; start < words.length; start += 1) {
        for (let end = start + 1; end <= Math.min(words.length, start + maxWords); end += 1) {
          const part = words.slice(start, end);
          if (part.length === 1 && skipped.has(part[0])) continue;
          const found = named(part);
          if (found) runs.push({ start, end, leftOut: [], ...found });
        }
      }
    }
    const longest = runs.filter((run) => !runs.some((other) => isInside(run, other)));
    const partsOf = own.hasCompounds ? readers.find(({ language }) => language.code === own.code)?.partsOf : undefined;
    const parts = words.flatMap((word, start) => {
      if (!partsOf || skipped.has(word) || longest.some((run) => run.start <= start && start < run.end)) return [];
      return partsOf(word, skipped).map((part) => ({ start, end: start + 1, isGuess: true, ...part }));
    });
    // "egg replacer"
    return [...longest, ...parts].map((run) => (substituteWords.includes(words[run.end]) ? { ...run, leftOut: run.contents } : run));
  };
}
