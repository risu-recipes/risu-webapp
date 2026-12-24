import type { Ingredient, IngredientCategory } from "../../../models/recipe";
import { moveTo, updateAt } from "../../../utils/listOps";
import { isBlankIngredient } from "./editorRecipe";

type Groups = IngredientCategory[];

export interface IngredientPlace {
  groupIndex: number;
  index: number;
  /** How many ingredients its group has, a blank line not counted */
  count: number;
}

/** Where an ingredient stands; undefined when it is gone */
export function placeOfIngredient(groups: Groups, id: string): IngredientPlace | undefined {
  for (const [groupIndex, { ingredients }] of groups.entries()) {
    const index = ingredients.findIndex((ingredient) => ingredient.id === id);
    if (index >= 0) return { groupIndex, index, count: ingredients.filter((ingredient) => !isBlankIngredient(ingredient)).length };
  }
  return undefined;
}

/** The groups with the ingredient of the same id replaced and, with `to`, moved to that place in its group */
export function saveIngredient(groups: Groups, ingredient: Ingredient, to?: number): Groups {
  const place = placeOfIngredient(groups, ingredient.id);
  if (!place) return groups;
  return updateAt(groups, place.groupIndex, (group) => ({
    ...group,
    ingredients: moveTo(updateAt(group.ingredients, place.index, () => ingredient), place.index, to ?? place.index),
  }));
}

export function removeIngredient(groups: Groups, id: string): Groups {
  const place = placeOfIngredient(groups, id);
  if (!place) return groups;
  return updateAt(groups, place.groupIndex, (group) => ({ ...group, ingredients: group.ingredients.filter((ingredient) => ingredient.id !== id) }));
}

/** A new line at the end of a group; a line left blank elsewhere goes. A recipe without groups gets its first one. */
export function addIngredientLine(groups: Groups, groupIndex: number, line: Ingredient): Groups {
  if (groups.length === 0) return [{ name: "", ingredients: [line] }];
  return groups.map((group, index) => {
    const ingredients = group.ingredients.some(isBlankIngredient) ? group.ingredients.filter((i) => !isBlankIngredient(i)) : group.ingredients;
    if (index === groupIndex) return { ...group, ingredients: [...ingredients, line] };
    return ingredients === group.ingredients ? group : { ...group, ingredients };
  });
}

/** The ingredient that takes the focus once `id` is deleted: the next in its group, else the one before */
export function neighbourOfIngredient(groups: Groups, id: string): string | undefined {
  const place = placeOfIngredient(groups, id);
  if (!place) return undefined;
  const { ingredients } = groups[place.groupIndex]!;
  return (ingredients[place.index + 1] ?? ingredients[place.index - 1])?.id;
}

/** The blank line a new recipe starts with, ready to type in */
export function blankLineOf(groups: Groups): string | null {
  return groups.map((group) => group.ingredients.at(-1)).find((last) => last && isBlankIngredient(last))?.id ?? null;
}
