import type { CategoryInput, MealSlot } from "@risu/shared/category";
import type { AppLocale } from "@risu/shared/user";
import type { Db, Tx } from "../../db/connection";
import { count, eq } from "drizzle-orm";
import { categories } from "../../db/schema";
import { seedOnce } from "../instance/seedOnce";

export const categoriesSeededKey = "categoriesSeeded";

/** `slot`: default meal plan rule; `mealShare`: share of the day */
const looks: (Omit<CategoryInput, "name"> & { slot?: MealSlot })[] = [
  { icon: "egg", tint: "breakfast", mealShare: 25, slot: "breakfast" },
  { icon: "salad", tint: "lunch", mealShare: 35, slot: "lunch" },
  { icon: "main", tint: "dinner", mealShare: 35, slot: "dinner" },
  { icon: "dessert", tint: "dessert", mealShare: 10 },
];

/** In the order of `looks` */
const names: Record<AppLocale, string[]> = {
  en: ["Breakfast", "Lunch", "Dinner", "Dessert"],
  de: ["Frühstück", "Mittagessen", "Abendessen", "Nachtisch"],
};

/** Only on a fresh instance, never again */
export function seedDefaultCategories(db: Db, locale: AppLocale): void {
  seedOnce(
    db,
    categoriesSeededKey,
    (tx) => (tx.select({ value: count() }).from(categories).get()?.value ?? 0) === 0,
    (tx) => {
      tx.insert(categories).values(looks.map(({ icon, tint, mealShare }, index) => ({ icon, tint, mealShare, name: names[locale][index] }))).run();
    }
  );
}

/** In lower case; a default category also has its names in every language */
export function categoryAliases(name: string): string[] {
  const lower = name.trim().toLowerCase();
  const lists = Object.values(names).map((list) => list.map((candidate) => candidate.toLowerCase()));
  const index = lists.map((list) => list.indexOf(lower)).find((found) => found >= 0);
  return index === undefined ? [lower] : [...new Set(lists.map((list) => list[index]!))];
}

/** Matches default names in any language */
export function defaultSlotOf(name: string): MealSlot | undefined {
  const lower = name.trim().toLowerCase();
  for (const list of Object.values(names)) {
    const index = list.findIndex((candidate) => candidate.toLowerCase() === lower);
    if (index >= 0) {
      return looks[index].slot;
    }
  }
  return undefined;
}

/** Only unrenamed defaults (setup picks the language after first start). True if any changed */
export function translateDefaultCategories(db: Tx, from: AppLocale, to: AppLocale): boolean {
  const rows = db.select({ id: categories.id, name: categories.name }).from(categories).all();
  const taken = new Set(rows.map((row) => row.name.toLowerCase()));
  let changed = false;
  names[from].forEach((name, index) => {
    const row = rows.find((candidate) => candidate.name === name);
    const target = names[to][index];
    if (row && !taken.has(target.toLowerCase())) {
      db.update(categories).set({ name: target }).where(eq(categories.id, row.id)).run();
      changed = true;
    }
  });
  return changed;
}
