import type { FoodNameEntry, FoodNamesList } from "@risu/shared/foods/foodApi";

/** A food of the list as `GET /api/v1/foods` returns it, for tests */
export function makeFood(id: string, name: string, plural = name, patch: Partial<FoodNameEntry> = {}): FoodNameEntry {
  return {
    id,
    names: { en: { name, plural, spellings: [] }, de: { name, plural, spellings: [] } },
    parent: null,
    image: null,
    aisle: "other",
    uses: 0,
    ...patch,
  };
}

/** A few foods: eggs, spinach, feta, filo pastry, and the staples salt, black pepper, olive oil, butter, flour, sugar */
export const kitchenFoods: FoodNameEntry[] = [
  makeFood("egg", "Egg", "Eggs", { uses: 9 }),
  makeFood("spinach", "Spinach", "Spinach", { uses: 5 }),
  makeFood("baby-spinach", "Baby spinach", "Baby spinach", { parent: "spinach" }),
  makeFood("feta", "Feta", "Feta", { uses: 4 }),
  makeFood("filo-pastry", "Filo pastry"),
  makeFood("garlic", "Garlic"),
  makeFood("vinegar", "Vinegar"),
  makeFood("salt", "Salt"),
  makeFood("black-pepper", "Black pepper"),
  makeFood("olive-oil", "Olive oil"),
  makeFood("butter", "Butter"),
  makeFood("flour", "Flour"),
  makeFood("sugar", "Sugar"),
];

export const kitchenFoodList: FoodNamesList = { foods: kitchenFoods, ambiguous: { en: [], de: [] }, hints: {} };
