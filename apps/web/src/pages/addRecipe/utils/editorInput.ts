import type { Ingredient, IngredientCategory } from "../../../models/recipe";
import { i18n } from "../../../i18n/i18n";

interface EnterKeyEvent {
  key: string;
  shiftKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  preventDefault: () => void;
}

/**
 * Enter in a row field adds a row after the last one instead of submitting
 * the form. Enter with Shift, Ctrl or Meta is left alone.
 */
export function handleRowEnter(
  event: EnterKeyEvent,
  isLast: boolean,
  onAdd: () => void
) {
  if (event.key !== "Enter" || event.shiftKey || event.ctrlKey || event.metaKey) {
    return;
  }
  event.preventDefault();
  if (isLast) onAdd();
}

/** What a step needs of an ingredient to link it. */
export type IngredientName = Pick<Ingredient, "id" | "name">;

/** The ingredients of all groups, as steps link them. */
export function ingredientNamesOf(groups: IngredientCategory[]): IngredientName[] {
  return groups.flatMap((group) => group.ingredients.map(({ id, name }) => ({ id, name })));
}

/** Whether two lists name the same ingredients in the same order. */
export function sameIngredientNames(a: IngredientName[], b: IngredientName[]): boolean {
  return a.length === b.length && a.every((ingredient, i) => ingredient.id === b[i]?.id && ingredient.name === b[i]?.name);
}

/** Named ingredients a step does not link yet. */
export function getLinkableIngredients(ingredients: IngredientName[], refs: string[]): IngredientName[] {
  return ingredients.filter((i) => i.name && !refs.includes(i.id));
}

/** Name of the linked ingredient; a placeholder when it is unnamed or gone. */
export function ingredientLabel(ingredients: IngredientName[], ref: string): string {
  return ingredients.find((i) => i.id === ref)?.name || i18n.t("editor:ingredients.unnamed");
}

/** Which actions of a list row's menu are unavailable at this position. */
export function getDisabledRowActions(index: number, count: number): string[] {
  return [
    ...(index === 0 ? ["up"] : []),
    ...(index === count - 1 ? ["down"] : []),
    ...(count <= 1 ? ["remove"] : []),
  ];
}

/** Tapping the current star clears the rating, any other star sets it. */
export function nextRating(current: number, star: number): number {
  return star === current ? 0 : star;
}

/** Cleared number fields report NaN. */
export function numberOrZero(value: number): number {
  return Number.isNaN(value) ? 0 : value;
}

export function minutesToSeconds(minutes: number): number {
  // The API takes whole seconds
  return Math.round(numberOrZero(minutes) * 60);
}

export function secondsToMinutes(seconds: number): number {
  return Math.round(seconds / 60);
}
