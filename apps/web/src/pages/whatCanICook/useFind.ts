import type { CookResults, CookScope, SimilarRecipes } from "@risu/shared/cook";
import type { FoundCounts } from "./offer";
import type { FindParams } from "@/utils/whatCanICook/findParams";
import { getCookResults, getSimilarRecipes } from "@/api/cook";
import { offerOf } from "./offer";
import { useSettledSearch } from "./useSettledSearch";

/** What a search answered */
export interface Found<T> {
  /** What was searched for */
  ids: string[];
  results: T;
  /** Asked only when the library was searched and has no matches: what everyone's recipes have */
  everyone?: T;
}

/** A search as one text, "mine:egg,spinach", so it is the same search as long as the text is */
const keyOf = (scope: CookScope, ids: readonly string[]) => (ids.length > 0 ? `${scope}:${ids.join(",")}` : null);
const readKey = (key: string) => {
  const split = key.indexOf(":");
  return { scope: key.slice(0, split) as CookScope, ids: key.slice(split + 1).split(",") };
};

const matchCounts = ({ ready, almost, twoMissing, closest }: CookResults): FoundCounts => ({ matches: ready.length + almost.length + twoMissing.length, closest: closest.length });
const similarCounts = ({ matches }: SimilarRecipes): FoundCounts => ({ matches: matches.length, closest: 0 });

async function search<T>(key: string, ask: (ids: string[], scope: CookScope) => Promise<T>, countsOf: (results: T) => FoundCounts): Promise<Found<T>> {
  const { scope, ids } = readKey(key);
  const results = await ask(ids, scope);
  return scope === "mine" && countsOf(results).matches === 0 ? { ids, results, everyone: await ask(ids, "everyone") } : { ids, results };
}
const loadMatches = (key: string) => search(key, getCookResults, matchCounts);
const loadSimilar = (key: string) => search(key, (ids, scope) => getSimilarRecipes(ids, { scope }), similarCounts);

/** The results for the scope: after an empty library the ones of everyone are there already when they are chosen */
function inScope<T>(found: Found<T> | undefined, scope: CookScope): T | undefined {
  return (scope === "everyone" ? found?.everyone : undefined) ?? found?.results;
}

/** The search of the open tab: the same data for the count on the button and for the results */
export function useFind(params: FindParams, isResults: boolean, refreshKey: number) {
  const scope = params.from;
  const isFoods = params.start === "foods";
  const matches = useSettledSearch(isFoods ? keyOf(scope, params.foods) : null, loadMatches, { isUrgent: isResults, refreshKey });
  const similar = useSettledSearch(isFoods ? null : keyOf(scope, params.recipes), loadSimilar, { isUrgent: isResults, refreshKey });
  const { isCurrent, error, retry } = isFoods ? matches : similar;
  const [shownMatches, shownSimilar] = [inScope(matches.results, scope), inScope(similar.results, scope)];
  const [shown, everyone] = isFoods
    ? [shownMatches && matchCounts(shownMatches), matches.results?.everyone && matchCounts(matches.results.everyone)]
    : [shownSimilar && similarCounts(shownSimilar), similar.results?.everyone && similarCounts(similar.results.everyone)];
  return {
    matches: shownMatches,
    similar: shownSimilar,
    /** The answer about the picked recipes, whatever the scope */
    foundSimilar: similar.results,
    /** How many match; undefined while the first search runs */
    count: shown?.matches,
    /** The best there is to show for the picks; undefined while the first search runs, null when there is nothing */
    offer: shown && offerOf(shown, scope === "mine" ? everyone : undefined),
    isCurrent,
    error,
    retry,
  };
}
