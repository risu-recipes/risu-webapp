import type { CategoryInput, MealSlot } from "@risu/shared/category";
import type { Db } from "../../db/connection";
import type { MailLocale } from "../email/templates";
import type { Tx } from "../instance/seedOnce";
import { count, eq } from "drizzle-orm";
import { categories } from "../../db/schema";
import { seedOnce } from "../instance/seedOnce";

export const categoriesSeededKey = "categoriesSeeded";

/** `slot`: the default meal plan slot a new plan makes a rule with this category for; `mealShare`: the share of the day for the nutrition card */
const looks: (Omit<CategoryInput, "name"> & { slot?: MealSlot })[] = [
  { icon: "egg", tint: "breakfast", mealShare: 25, slot: "breakfast" },
  { icon: "salad", tint: "lunch", mealShare: 35, slot: "lunch" },
  { icon: "main", tint: "dinner", mealShare: 35, slot: "dinner" },
  { icon: "dessert", tint: "dessert", mealShare: 10 },
];

/** The names of the defaults per language, in the order of `looks` */
const names: Record<MailLocale, string[]> = {
  en: ["Breakfast", "Lunch", "Dinner", "Dessert"],
  de: ["Frühstück", "Mittagessen", "Abendessen", "Nachtisch"],
};

/** Breakfast, Lunch, Dinner and Dessert in the instance language on a fresh instance; never again once they were created or removed */
export function seedDefaultCategories(db: Db, locale: MailLocale): void {
  seedOnce(
    db,
    categoriesSeededKey,
    (tx) => (tx.select({ value: count() }).from(categories).get()?.value ?? 0) === 0,
    (tx) => {
      tx.insert(categories).values(looks.map(({ icon, tint, mealShare }, index) => ({ icon, tint, mealShare, name: names[locale][index] }))).run();
    }
  );
}

/** The default slot a category is for when it has a default category's name ("Dinner", "Abendessen"), in any language */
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

/** Renames the defaults nobody renamed into another language (the setup picks the language after the first start). Returns whether any changed */
export function translateDefaultCategories(db: Tx, from: MailLocale, to: MailLocale): boolean {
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
