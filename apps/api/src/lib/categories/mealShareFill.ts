import type { Db } from "../../db/connection";
import { eq, isNull } from "drizzle-orm";
import { categories } from "../../db/schema";
import { seedOnce } from "../instance/seedOnce";

export const categoryMealSharesSeededKey = "categoryMealSharesSeeded";

type Meal = "breakfast" | "lunch" | "dinner" | "snack";

/** The shares the nutrition card took from category names before admins could set them */
const shares: Record<Meal, number> = { breakfast: 25, lunch: 35, dinner: 35, snack: 10 };

/** Words in category names, English and German, folded (see `foldWord`) */
const mealWords: Record<Meal, string[]> = {
  breakfast: ["breakfast", "fruhstuck", "brunch"],
  lunch: ["lunch", "mittag", "mittagessen"],
  dinner: ["dinner", "abendessen", "abendbrot", "supper"],
  snack: ["snack", "dessert", "nachtisch", "kuchen", "cake", "cookie", "cookies", "kekse", "drink", "getrank", "sweets", "susses"],
};

/** Lower case without accents or umlaut dots, ß as ss: "Frühstück" is "fruhstuck" */
function foldWord(text: string): string {
  return text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replaceAll("ß", "ss");
}

/** A word of the name names the meal as it is, or as a plural ("Desserts", "Snacks") */
const names = (word: string, list: string[]) => list.includes(word) || (word.endsWith("s") && list.includes(word.slice(0, -1)));

/** The share a category name stood for: exactly one of breakfast, lunch, dinner or snack in its words, else null */
export function mealShareFromName(name: string): number | null {
  const words = foldWord(name).split(/\P{L}+/u).filter(Boolean);
  const found = (Object.keys(mealWords) as Meal[]).filter((meal) => words.some((word) => names(word, mealWords[meal])));
  return found.length === 1 ? shares[found[0]] : null;
}

/**
 * Gives the categories of an instance from before the shares existed the share their name stood for, once: a share an
 * admin clears later stays cleared. Runs after the default categories, which come with their shares.
 */
export function fillCategoryMealShares(db: Db): void {
  seedOnce(
    db,
    categoryMealSharesSeededKey,
    () => true,
    (tx) => {
      for (const row of tx.select({ id: categories.id, name: categories.name }).from(categories).where(isNull(categories.mealShare)).all()) {
        const mealShare = mealShareFromName(row.name);
        if (mealShare !== null) tx.update(categories).set({ mealShare }).where(eq(categories.id, row.id)).run();
      }
    }
  );
}
