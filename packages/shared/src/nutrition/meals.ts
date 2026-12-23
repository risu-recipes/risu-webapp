import type { DailyNeeds } from "./dailyNeeds";

export const meals = ["breakfast", "lunch", "dinner", "main", "snack"] as const;
/** What a recipe is eaten as; "main" when its categories say lunch and dinner, or nothing */
export type Meal = (typeof meals)[number];

/** The share of the day's energy one meal gets */
export const mealShares: Record<Meal, number> = { breakfast: 0.25, lunch: 0.35, dinner: 0.35, main: 0.35, snack: 0.1 };

/** Words in category names, English and German, folded (see `foldWord`) */
const mealWords: Record<Exclude<Meal, "main">, string[]> = {
  breakfast: ["breakfast", "fruhstuck", "brunch"],
  lunch: ["lunch", "mittag", "mittagessen"],
  dinner: ["dinner", "abendessen", "abendbrot", "supper"],
  snack: ["snack", "dessert", "nachtisch", "kuchen", "cake", "cookie", "cookies", "kekse", "drink", "getrank", "sweets", "susses"],
};

/** Lower case without accents or umlaut dots, ß as ss: "Frühstück" is "fruhstuck" */
function foldWord(text: string): string {
  return text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replaceAll("ß", "ss");
}

function wordsOf(name: string): string[] {
  return foldWord(name).split(/\P{L}+/u).filter(Boolean);
}

/** A word of a category name names the meal as it is, or as a plural ("Desserts", "Snacks") */
const names = (word: string, list: string[]) => list.includes(word) || (word.endsWith("s") && list.includes(word.slice(0, -1)));

/** The meal a recipe is from its category names: exactly one of breakfast, lunch, dinner or snack, else "main" */
export function mealOf(categoryNames: string[]): Meal {
  const words = categoryNames.flatMap(wordsOf);
  const found = (Object.keys(mealWords) as Exclude<Meal, "main">[]).filter((meal) => words.some((word) => names(word, mealWords[meal])));
  return found.length === 1 ? found[0] : "main";
}

/** How many servings fill the meal's share of the day, to the nearest half and at least half a serving */
export function servingsFor(kcalPerServing: number, needs: Pick<DailyNeeds, "kcal">, meal: Meal): number {
  if (!(kcalPerServing > 0)) return 0.5;
  return Math.max(0.5, Math.round(((needs.kcal * mealShares[meal]) / kcalPerServing) * 2) / 2);
}
