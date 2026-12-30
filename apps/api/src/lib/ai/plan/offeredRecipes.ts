import type { Candidate, PlannedRecipe } from "../../mealPlan/planFill";
import { foldText } from "@risu/shared/text";
import { longestUnusedFirst } from "../../mealPlan/planFill";

/** The AI reads them all, so more would cost more and take longer */
export const maxOffered = 250;
/** Leaves room for others when a wish names a common ingredient */
const maxWished = 150;
/** Each is compared with every word of every recipe, and a talk may be very long */
const maxWishWords = 200;

export interface RecipeText {
  title: string;
  /** Names, the first ones first */
  ingredients: readonly string[];
}

const wordsOf = (text: string) => foldText(text).split(/[^\p{L}\p{N}]+/u).filter((word) => word.length > 2);

/** Short words only match the start of a word, else "ei" is in every "Reis" */
const minInside = 5;
const isAlike = (wished: string, word: string) => word.startsWith(wished) || (word.length > 3 && wished.startsWith(word)) || (wished.length >= minInside && word.includes(wished));

function matchesWish(wishes: readonly string[], { title, ingredients }: RecipeText): boolean {
  const words = wordsOf([title, ...ingredients].join(" "));
  return wishes.some((wished) => words.some((word) => isAlike(wished, word)));
}

/** One of each list in turn, without repeats */
function takeTurns<T>(lists: readonly (readonly T[])[], max: number): T[] {
  const taken = new Set<T>();
  const longest = Math.max(0, ...lists.map((list) => list.length));
  for (let index = 0; index < longest; index++) {
    for (const list of lists) {
      if (index < list.length && taken.size < max) taken.add(list[index]);
    }
  }
  return [...taken];
}

interface OfferArgs {
  /** What may go into each slot or group of slots */
  pools: readonly (readonly Candidate[])[];
  texts: ReadonlyMap<string, RecipeText>;
  /** What the person wrote, the latest last */
  wishes: string;
  /** Ids to offer in any case, as they are in the suggestion the talk is about */
  current: ReadonlySet<string>;
  planned: readonly PlannedRecipe[];
  seed: string;
}

/**
 * The recipes the AI may choose from: what the wishes name first, then the ones unused for longest. Every pool gets its
 * share, and so do saved recipes and those of Discover
 */
export function offeredRecipes({ pools, texts, wishes, current, planned, seed }: OfferArgs): Candidate[] {
  const all = [...new Set(pools.flat())];
  const words = [...new Set(wordsOf(wishes).toReversed())].slice(0, maxWishWords);
  const wished = words.length === 0 ? [] : all.filter(({ id }) => matchesWish(words, texts.get(id) ?? { title: "", ingredients: [] }));
  const isWished = new Set(wished);
  // Sorted once, as there can be a pool for each of a hundred meals
  const sorted = longestUnusedFirst(all, planned, seed);
  const sortedPools = pools.map((pool) => new Set(pool)).map((pool) => sorted.filter((candidate) => pool.has(candidate)));
  const inTurns = (list: readonly Candidate[]) => takeTurns([list.filter(({ isUnsaved }) => !isUnsaved), list.filter(({ isUnsaved }) => isUnsaved)], maxOffered);
  const first = [...all.filter(({ id }) => current.has(id)), ...takeTurns(sortedPools.map((pool) => inTurns(pool.filter((candidate) => isWished.has(candidate)))), maxWished)];
  return [...new Set([...first, ...takeTurns(sortedPools.map(inTurns), maxOffered)])].slice(0, maxOffered);
}
