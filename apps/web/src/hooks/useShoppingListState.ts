import type { MergedList, ShoppingList, ShoppingRemoval, ShoppingRemoved } from "@risu/shared/shopping";
import type { ManualItemInput } from "../api/shoppingList";
import { toast } from "@heroui/react";
import { mergeItems } from "@risu/shared/shopping";
import { useCallback, useEffect, useMemo, useState } from "react";
import * as shoppingApi from "../api/shoppingList";
import { useAuth } from "../contexts/authContext";
import { useLive } from "../contexts/liveContext";
import { i18n } from "../i18n/i18n";
import { newerList, withGroupMultiplier, withItemsChecked } from "../pages/shoppingList/utils/shoppingListUtils";
import { useAsync } from "./useAsync";

export interface ShoppingListState {
  /** Null until loaded, and for visitors */
  list: ShoppingList | null;
  isLoading: boolean;
  isError: boolean;
  retry: () => void;
  /** The list as one line per ingredient, amounts in the user's unit setting */
  merged: MergedList;
  /** Each change answers whether it was saved; a failure shows a toast and loads the list again */
  toggleItems: (ids: string[], checked: boolean) => Promise<boolean>;
  addRecipe: (recipeId: string, amountMultiplier: number) => Promise<boolean>;
  addItem: (input: ManualItemInput) => Promise<boolean>;
  /** Changes an item typed in by hand */
  editItem: (itemId: string, input: ManualItemInput) => Promise<boolean>;
  setServings: (groupId: string, amountMultiplier: number) => Promise<boolean>;
  /** The removals answer what they took out (to undo it with `restore`), or null when they failed */
  removeRecipe: (groupId: string) => Promise<ShoppingRemoved | null>;
  removeItem: (itemId: string) => Promise<ShoppingRemoved | null>;
  clearChecked: () => Promise<ShoppingRemoved | null>;
  clearAll: () => Promise<ShoppingRemoved | null>;
  restore: (removed: ShoppingRemoved) => Promise<boolean>;
}

const emptyList: Pick<ShoppingList, "recipes" | "manual"> = { recipes: [], manual: [] };
const waitForAuth = () => new Promise<never>(() => {});

/**
 * The signed-in user's shopping list (their household's when they are in one). Changes show at once
 * and are saved through the API; the list with the highest version wins, so a late answer never
 * puts back an older state. It loads again when another device changed the list.
 */
export function useShoppingListState(): ShoppingListState {
  const { user, isLoading: isAuthLoading } = useAuth();
  const { shoppingListVersion, membership } = useLive();
  const userId = user?.id;
  const load = useCallback(
    () => (isAuthLoading ? waitForAuth() : userId ? shoppingApi.getShoppingList() : Promise.resolve(null)),
    // membership is no input of the request, but a new household means another list
    // eslint-disable-next-line react/exhaustive-deps
    [isAuthLoading, userId, membership]
  );
  // Reloads after a failed save keep the last list on screen, which a retry would drop (offline in the shop)
  const [reloads, setReloads] = useState(0);
  const { data, error, isLoading, retry } = useAsync(load, shoppingListVersion + reloads);
  // What this device changed itself, until the next load brings a list at least as new
  const [local, setLocal] = useState<ShoppingList | null>(null);
  // Another household has another list, whose versions are not comparable with the old one's
  useEffect(() => setLocal(null), [membership]);
  useEffect(() => {
    const reload = () => setReloads((count) => count + 1);
    window.addEventListener("online", reload);
    return () => window.removeEventListener("online", reload);
  }, []);
  const list = userId ? newerList(data ?? null, local) : null;

  const merged = useMemo(() => mergeItems(list ?? emptyList, { units: user?.units ?? "original" }), [list, user?.units]);

  const failed = useCallback(() => {
    toast.danger(i18n.t("shopping:saveFailed"));
    setLocal(null);
    setReloads((count) => count + 1);
  }, []);

  const save = useCallback(
    async (call: () => Promise<ShoppingList>) => {
      try {
        const next = await call();
        setLocal((current) => newerList(next, current));
        return true;
      } catch (saveError) {
        console.error(saveError);
        failed();
        return false;
      }
    },
    [failed]
  );

  const remove = useCallback(
    async (call: () => Promise<ShoppingRemoval>) => {
      let removal: ShoppingRemoval | undefined;
      const saved = await save(async () => {
        removal = await call();
        return removal.list;
      });
      return saved && removal ? removal.removed : null;
    },
    [save]
  );

  // Shows a change before the server has confirmed it
  const showNow = useCallback(
    (change: (current: ShoppingList) => ShoppingList) =>
      setLocal((current) => {
        const base = newerList(data ?? null, current);
        return base ? change(base) : current;
      }),
    [data]
  );

  const toggleItems = useCallback(
    (ids: string[], checked: boolean) => {
      showNow((current) => withItemsChecked(current, ids, checked));
      return save(() => shoppingApi.checkItems(ids, checked));
    },
    [showNow, save]
  );

  const setServings = useCallback(
    (groupId: string, amountMultiplier: number) => {
      showNow((current) => withGroupMultiplier(current, groupId, amountMultiplier));
      return save(() => shoppingApi.setGroupServings(groupId, amountMultiplier));
    },
    [showNow, save]
  );

  const isError = error !== undefined;
  const isListLoading = isLoading && list === null;
  // One value per change, so the consumers of the context do not render again with every live event
  return useMemo<ShoppingListState>(
    () => ({
      list,
      isLoading: isListLoading,
      isError,
      retry,
      merged,
      toggleItems,
      addRecipe: (recipeId, amountMultiplier) => save(() => shoppingApi.addRecipeToList(recipeId, amountMultiplier)),
      addItem: (input) => save(() => shoppingApi.addManualItem(input)),
      editItem: (itemId, input) => save(() => shoppingApi.editManualItem(itemId, input)),
      setServings,
      removeRecipe: (groupId) => remove(() => shoppingApi.removeGroup(groupId)),
      removeItem: (itemId) => remove(() => shoppingApi.removeItem(itemId)),
      clearChecked: () => remove(() => shoppingApi.clearChecked()),
      clearAll: () => remove(() => shoppingApi.clearList()),
      restore: (removed) => save(() => shoppingApi.restoreRemoved(removed)),
    }),
    [list, isListLoading, isError, retry, merged, toggleItems, save, setServings, remove]
  );
}
