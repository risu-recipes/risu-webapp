import type { ShoppingList, ShoppingRecipeGroup } from "@risu/shared/shopping";
import { i18n } from "@/i18n/i18n";

/**
 * The list with the higher version; at the same version `latest` wins.
 * Versions of two lists (the household changed) say nothing, then `held` wins.
 */
export function newerList(held: ShoppingList | null, latest: ShoppingList | null): ShoppingList | null {
  if (held && latest && held.id !== latest.id) return held;
  if (latest && (!held || latest.version >= held.version)) return latest;
  return held;
}

/** For display until the server answers */
export function withItemsChecked(list: ShoppingList, ids: string[], checked: boolean): ShoppingList {
  const set = new Set(ids);
  const update = <T extends { id: string }>(item: T): T => (set.has(item.id) ? { ...item, checked } : item);
  return {
    ...list,
    recipes: list.recipes.map((group) => ({ ...group, items: group.items.map(update) })),
    manual: list.manual.map(update),
  };
}

/** For display until the server answers */
export function withGroupMultiplier(list: ShoppingList, groupId: string, amountMultiplier: number): ShoppingList {
  return { ...list, recipes: list.recipes.map((group) => (group.id === groupId ? { ...group, amountMultiplier } : group)) };
}

export interface ShoppingListView {
  active: ShoppingRecipeGroup[];
  checked: ShoppingRecipeGroup[];
}

/** A group without items in a view is left out of it */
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

export function countOpenItems(list: ShoppingList | null): number {
  if (!list) return 0;
  const items = [...list.recipes.flatMap((group) => group.items), ...list.manual];
  return items.filter((item) => !item.checked).length;
}

// Float multipliers (desired / base) drift, so compare with a tolerance
const MULTIPLIER_EPSILON = 1e-6;

interface AddButtonStateInput {
  /** The recipe's group on the list, if it was added before. */
  existing: Pick<ShoppingRecipeGroup, "amountMultiplier"> | undefined;
  amountMultiplier: number;
  isSaving: boolean;
}

export function getAddButtonState({
  existing,
  amountMultiplier,
  isSaving,
}: AddButtonStateInput): { label: string; isDisabled: boolean } {
  const isAdded = existing !== undefined;
  const amountChanged =
    isAdded &&
    Math.abs(existing.amountMultiplier - amountMultiplier) > MULTIPLIER_EPSILON;
  const isDisabled = (isAdded && !amountChanged) || isSaving;

  const label = amountChanged
    ? i18n.t("shopping:addButton.update")
    : isAdded
      ? i18n.t("shopping:addButton.added")
      : i18n.t("shopping:addButton.add");

  return { label, isDisabled };
}
