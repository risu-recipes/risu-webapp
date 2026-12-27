import type { DifficultyLevel } from "@risu/shared/recipe";
import type { Ingredient, IngredientCategory } from "@/models/recipe";
import { i18n } from "@/i18n/i18n";

interface EnterKeyEvent {
  key: string;
  shiftKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  preventDefault: () => void;
}

export function isPlainEnter({ key, shiftKey, ctrlKey, metaKey }: Omit<EnterKeyEvent, "preventDefault">): boolean {
  return key === "Enter" && !shiftKey && !ctrlKey && !metaKey;
}

/** Enter adds a row at the end instead of submitting; with Shift, Ctrl or Meta it is left alone */
export function handleRowEnter(
  event: EnterKeyEvent,
  isLast: boolean,
  onAdd: () => void
) {
  if (!isPlainEnter(event)) return;
  event.preventDefault();
  if (isLast) onAdd();
}

export type IngredientName = Pick<Ingredient, "id" | "name">;

export function ingredientNamesOf(groups: IngredientCategory[]): IngredientName[] {
  return groups.flatMap((group) => group.ingredients.map(({ id, name }) => ({ id, name })));
}

export function sameIngredientNames(a: IngredientName[], b: IngredientName[]): boolean {
  return a.length === b.length && a.every((ingredient, i) => ingredient.id === b[i]?.id && ingredient.name === b[i]?.name);
}

/** Kept ones stay in order, new ones follow */
export function changedRefs(refs: string[], ticked: string[]): string[] {
  return [...refs.filter((ref) => ticked.includes(ref)), ...ticked.filter((id) => !refs.includes(id))];
}

export function ingredientLabel(ingredients: IngredientName[], ref: string): string {
  return ingredients.find((i) => i.id === ref)?.name || i18n.t("editor:ingredients.unnamed");
}

export function getDisabledMoves(index: number, count: number): string[] {
  return [
    ...(index === 0 ? ["up"] : []),
    ...(index === count - 1 ? ["down"] : []),
  ];
}

/** Stored 1 to 5; a level shown for another number keeps that number */
export const levelDifficulty: Record<DifficultyLevel, number> = { easy: 1, medium: 3, hard: 5 };

/** Tapping the current star clears the rating, any other star sets it. */
export function nextRating(current: number, star: number): number {
  return star === current ? 0 : star;
}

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
