import type { FoodGroup } from "@risu/shared/cook";
import type { FoodNameEntry } from "@risu/shared/foods/foodApi";
import { foodGroupOf, foodGroups } from "@risu/shared/cook";
import { foodsOf } from "../../../utils/foods/foodText";

export interface OfferedGroup {
  id: FoodGroup;
  foods: FoodNameEntry[];
}

/** The suggested foods in their groups, each followed by the foods picked through the search that are not suggested; empty groups left out */
export function offeredFoods(byId: ReadonlyMap<string, FoodNameEntry>, suggested: readonly string[], searched: readonly string[]): OfferedGroup[] {
  const parentOf = (id: string) => byId.get(id)?.parent;
  const foods = foodsOf(byId, [...new Set([...suggested, ...searched])]);
  return foodGroups
    .map((id) => ({ id, foods: foods.filter((food) => foodGroupOf(food, parentOf) === id) }))
    .filter((group) => group.foods.length > 0);
}
