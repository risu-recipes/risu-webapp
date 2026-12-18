import type { ShoppingList, ShoppingRecipeGroup } from "@risu/shared/shopping";
import { i18n } from "../../../i18n/i18n";

/** The list with the higher version; at the same version `latest` wins, as it holds what this device changed since */
export function newerList(held: ShoppingList | null, latest: ShoppingList | null): ShoppingList | null {
  if (latest && (!held || latest.version >= held.version)) return latest;
  return held;
}

/** Sets the checked flag of items, for the display until the server has answered */
export function withItemsChecked(list: ShoppingList, ids: string[], checked: boolean): ShoppingList {
  const set = new Set(ids);
  const update = <T extends { id: string }>(item: T): T => (set.has(item.id) ? { ...item, checked } : item);
  return {
    ...list,
    recipes: list.recipes.map((group) => ({ ...group, items: group.items.map(update) })),
    manual: list.manual.map(update),
  };
}

/** Sets the servings multiplier of a group, for the display until the server has answered */
export function withGroupMultiplier(list: ShoppingList, groupId: string, amountMultiplier: number): ShoppingList {
  return { ...list, recipes: list.recipes.map((group) => (group.id === groupId ? { ...group, amountMultiplier } : group)) };
}

export interface ShoppingListView {
  active: ShoppingRecipeGroup[];
  checked: ShoppingRecipeGroup[];
}

/**
 * Splits the groups into the open and the checked items. A group without items in a view is left
 * out of that view.
 */
export function splitGroups(groups: ShoppingRecipeGroup[]): ShoppingListView {
  const active: ShoppingRecipeGroup[] = [];
  const checked: ShoppingRecipeGroup[] = [];
  for (const group of groups) {
    const open = group.items.filter((item) => !item.checked);
    const done = group.items.filter((item) => item.checked);
    if (open.length > 0) active.push({ ...group, items: open });
    if (done.length > 0) checked.push({ ...group, items: done });
  }
  return { active, checked };
}

function countItems(list: ShoppingList | null, isChecked: boolean): number {
  if (!list) return 0;
  const items = [...list.recipes.flatMap((group) => group.items), ...list.manual];
  return items.filter((item) => item.checked === isChecked).length;
}

export const countCheckedItems = (list: ShoppingList | null) => countItems(list, true);

/** Number of items that are not ticked off yet */
export const countOpenItems = (list: ShoppingList | null) => countItems(list, false);

// Floating-point multipliers (desiredAmount / baseAmount) can drift slightly,
// so compare with a small tolerance instead of strict equality.
const MULTIPLIER_EPSILON = 1e-6;

interface AddButtonStateInput {
  /** The recipe's group on the list, if it was added before. */
  existing: Pick<ShoppingRecipeGroup, "amountMultiplier"> | undefined;
  amountMultiplier: number;
  userLoggedIn: boolean;
  isSaving: boolean;
}

// Label (in the app language) and disabled state of the "add to shopping list" button.
export function getAddButtonState({
  existing,
  amountMultiplier,
  userLoggedIn,
  isSaving,
}: AddButtonStateInput): { label: string; isDisabled: boolean } {
  const isAdded = existing !== undefined;
  const amountChanged =
    isAdded &&
    Math.abs(existing.amountMultiplier - amountMultiplier) > MULTIPLIER_EPSILON;
  const isDisabled = (userLoggedIn && isAdded && !amountChanged) || isSaving;

  const label = !userLoggedIn
    ? i18n.t("shopping:addButton.logIn")
    : amountChanged
      ? i18n.t("shopping:addButton.update")
      : isAdded
        ? i18n.t("shopping:addButton.added")
        : i18n.t("shopping:addButton.add");

  return { label, isDisabled };
}
