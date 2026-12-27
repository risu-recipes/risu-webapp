import type { FoodNameEntry } from "@risu/shared/foods/foodApi";
import type { FoodIndex } from "@risu/shared/foods/linkRules";
import type { Ingredient } from "@/models/recipe";
import { foodAfterRename, withFood } from "@risu/shared/foods/linkRules";

/** Without the list, a choice stays only while the name grows */
const noMentions = { mentions: () => false };

/** A chosen food reverts to automatic once the name drops it */
export function renameIngredient(ingredient: Ingredient, name: string, foods: FoodIndex<FoodNameEntry> | null): Ingredient {
  return withFood({ ...ingredient, name }, foodAfterRename(ingredient.food, ingredient.name, name, foods?.matcher ?? noMentions));
}
