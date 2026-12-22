import type { UsdaFood } from "@risu/shared/foods/foodData";
import { foldText } from "@risu/shared/foods/normalize";
import { usdaFoods } from "./builtInFoods";

const maxResults = 25;

let folded: { food: UsdaFood; words: string[]; text: string }[] | undefined;

/**
 * Searches the USDA reference list by name: every word typed must start a word of the entry ("hot pep" finds
 * "Peppers, hot chili"). Entries starting with the first word come first, then shorter names.
 */
export function searchUsda(query: string): UsdaFood[] {
  folded ??= usdaFoods().foods.map((food) => {
    const text = foldText(food.name);
    return { food, text, words: text.split(/[^\p{L}\p{N}]+/u).filter(Boolean) };
  });
  const terms = foldText(query).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  if (terms.length === 0) return [];
  return folded
    .filter(({ words }) => terms.every((term) => words.some((word) => word.startsWith(term))))
    .map((entry) => ({ ...entry, first: entry.words[0]?.startsWith(terms[0]) ? 0 : 1 }))
    .sort((a, b) => a.first - b.first || a.text.length - b.text.length)
    .slice(0, maxResults)
    .map(({ food }) => food);
}
