import type { Ingredient } from "../../../models/recipe";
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

/** Named ingredients a step does not link yet. */
export function getLinkableIngredients(
  ingredients: Ingredient[],
  refs: string[]
): Ingredient[] {
  return ingredients.filter((i) => i.name && !refs.includes(i.id));
}

/** Name of the linked ingredient; a placeholder when it is unnamed or gone. */
export function ingredientLabel(ingredients: Ingredient[], ref: string): string {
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
