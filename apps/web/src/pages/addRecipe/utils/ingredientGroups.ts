import type { Ingredient, IngredientCategory } from "@/models/recipe";
import { updateAt } from "@/utils/listOps";
import { isBlankIngredient } from "./editorRecipe";

type Groups = IngredientCategory[];

interface IngredientPlace {
  groupIndex: number;
  index: number;
}

/** Undefined when gone */
export function placeOfIngredient(groups: Groups, id: string): IngredientPlace | undefined {
  for (const [groupIndex, { ingredients }] of groups.entries()) {
    const index = ingredients.findIndex((ingredient) => ingredient.id === id);
    if (index >= 0) return { groupIndex, index };
  }
  return undefined;
}

export function saveIngredient(groups: Groups, ingredient: Ingredient): Groups {
  const place = placeOfIngredient(groups, ingredient.id);
  if (!place) return groups;
  return updateAt(groups, place.groupIndex, (group) => ({
    ...group,
    ingredients: updateAt(group.ingredients, place.index, () => ingredient),
  }));
}

export function removeIngredient(groups: Groups, id: string): Groups {
  const place = placeOfIngredient(groups, id);
  if (!place) return groups;
  return updateAt(groups, place.groupIndex, (group) => ({ ...group, ingredients: group.ingredients.filter((ingredient) => ingredient.id !== id) }));
}

/** A blank line elsewhere goes; a recipe without groups gets its first */
export function addIngredientLine(groups: Groups, groupIndex: number, line: Ingredient): Groups {
  if (groups.length === 0) return [{ name: "", ingredients: [line] }];
  return groups.map((group, index) => {
    const ingredients = group.ingredients.some(isBlankIngredient) ? group.ingredients.filter((i) => !isBlankIngredient(i)) : group.ingredients;
    if (index === groupIndex) return { ...group, ingredients: [...ingredients, line] };
    return ingredients === group.ingredients ? group : { ...group, ingredients };
  });
}

/** Next in its group, else the one before */
export function neighbourOfIngredient(groups: Groups, id: string): string | undefined {
  const place = placeOfIngredient(groups, id);
  if (!place) return undefined;
  const { ingredients } = groups[place.groupIndex]!;
  return (ingredients[place.index + 1] ?? ingredients[place.index - 1])?.id;
}

export function blankLineOf(groups: Groups): string | null {
  return groups.map((group) => group.ingredients.at(-1)).find((last) => last && isBlankIngredient(last))?.id ?? null;
}
