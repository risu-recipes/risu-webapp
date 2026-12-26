import type { BatchShoppingResult, ShoppingAdded } from "@risu/shared/recipeBatch";
import type { ShoppingList, ShoppingRemoval, ShoppingRemoved } from "@risu/shared/shopping";
import type { ManualItemInput } from "../api/shoppingList";
import { toast } from "@heroui/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as shoppingApi from "../api/shoppingList";
import { useAuth } from "../contexts/authContext";
import { useLive } from "../contexts/liveContext";
import { i18n } from "../i18n/i18n";
import { apiErrorMessage } from "../utils/apiErrorMessage";
import { newerList, withGroupMultiplier, withItemsChecked } from "../utils/shopping/shoppingListUtils";
import { useAsync } from "./useAsync";
import { waitForAuth } from "./waitForAuth";

export interface ShoppingListState {
  /** Null until loaded, and for visitors */
  list: ShoppingList | null;
  isLoading: boolean;
  isError: boolean;
  retry: () => void;
  /** Each change answers whether it was saved; a failure shows a toast and loads the list again */
  toggleItems: (ids: string[], checked: boolean) => Promise<boolean>;
  /** `ingredientIds` adds only those (what is missing at home) */
  addRecipe: (recipeId: string, amountMultiplier: number, ingredientIds?: string[]) => Promise<boolean>;
  /** Answers what was put on the list (to undo it with `takeBackRecipes`), or null when it failed */
  addRecipes: (recipeIds: string[]) => Promise<ShoppingAdded | null>;
  takeBackRecipes: (added: ShoppingAdded) => Promise<boolean>;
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

type ListChange = (list: ShoppingList) => ShoppingList;

interface SaveOptions {
  /** What the request does to the list, to show it before the answer; a failure takes back only this one */
  change?: ListChange;
  /** The items or groups it changes, or "all": it is sent once the running changes of these are answered */
  touches?: readonly string[] | "all";
  /** Changes with the same key set the same thing: of those that wait in a row only the last is sent */
  key?: string;
}

interface RunningChange extends SaveOptions {
  isWaiting: boolean;
  isReplaced: boolean;
  /** Resolves once it is answered, whether it was saved or not */
  finished: Promise<void>;
}

/** Two requests of one item can overtake each other on a weak connection, so the later one has to wait for the earlier */
const mustWaitFor = (touches: SaveOptions["touches"], earlier: RunningChange) =>
  touches === "all" || earlier.touches === "all" || touches?.some((id) => earlier.touches?.includes(id));

/**
 * The signed-in user's shopping list (their household's when they are in one). The list with the highest version
 * wins, so a late answer never puts back an older state. A tick or new servings show at once: such a change stays on top
 * of whatever list comes in until its own request is answered, as the answer to an earlier one does not know it yet.
 * Changes of the same item or group are sent one after the other, so the last one also reaches the server last.
 * It loads again when another device changed the list, after a reconnect and after a failed change. The live event of a
 * change of this device comes before its answer, so a new version is only looked at once no change is being saved.
 */
export function useShoppingListState(): ShoppingListState {
  const { user, isLoading: isAuthLoading } = useAuth();
  const { shoppingListVersion, shoppingListResyncs, membership } = useLive();
  const userId = user?.id;
  const load = useCallback(
    () => (isAuthLoading ? waitForAuth() : userId ? shoppingApi.getShoppingList() : Promise.resolve(null)),
    // membership is no input of the request, but a new household means another list
    // eslint-disable-next-line react/exhaustive-deps
    [isAuthLoading, userId, membership]
  );
  const { data, error, isLoading, retry, reload } = useAsync(load, shoppingListResyncs);
  // The newest answer to a change of this device, until the next load brings a list at least as new
  const [answered, setAnswered] = useState<ShoppingList | null>(null);
  /** The changes that are not answered yet, oldest first; the ref knows one before the next render does */
  const [pending, setPending] = useState<RunningChange[]>([]);
  const pendingRef = useRef<RunningChange[]>([]);
  // Another household has another list, whose versions are not comparable with the old one's
  // eslint-disable-next-line react/set-state-in-effect
  useEffect(() => setAnswered(null), [membership]);
  useEffect(() => {
    // Not a retry, which would drop the list on screen (offline in the shop)
    window.addEventListener("online", reload);
    return () => window.removeEventListener("online", reload);
  }, [reload]);
  const newest = useMemo(() => (userId ? newerList(data ?? null, answered) : null), [userId, data, answered]);
  const list = useMemo(() => newest && pending.reduce((current, { change }) => change?.(current) ?? current, newest), [newest, pending]);

  const isSaving = pending.length > 0;
  const isOutdated = newest !== null && shoppingListVersion > newest.version;
  useEffect(() => {
    if (isOutdated && !isSaving) reload();
  }, [isOutdated, isSaving, shoppingListVersion, reload]);

  const updatePending = useCallback((next: RunningChange[]) => {
    pendingRef.current = next;
    setPending(next);
  }, []);

  const save = useCallback(async (call: () => Promise<ShoppingList>, options: SaveOptions = {}) => {
    const earlier = pendingRef.current.filter((entry) => mustWaitFor(options.touches, entry));
    const last = pendingRef.current.at(-1);
    if (last?.isWaiting && options.key !== undefined && last.key === options.key) last.isReplaced = true;
    let finish = () => {};
    const running: RunningChange = { ...options, isWaiting: earlier.length > 0, isReplaced: false, finished: new Promise((resolve) => (finish = resolve)) };
    updatePending([...pendingRef.current, running]);
    try {
      if (earlier.length > 0) await Promise.all(earlier.map(({ finished }) => finished));
      if (running.isReplaced) return true;
      running.isWaiting = false;
      const next = await call();
      setAnswered((current) => newerList(next, current));
      return true;
    } catch (error) {
      console.error(error);
      toast.danger(apiErrorMessage(error, i18n.t("shopping:saveFailed")));
      reload();
      return false;
    } finally {
      updatePending(pendingRef.current.filter((entry) => entry !== running));
      finish();
    }
  }, [reload, updatePending]);

  const remove = useCallback(
    async (call: () => Promise<ShoppingRemoval>) => {
      let removal: ShoppingRemoval | undefined;
      const saved = await save(async () => {
        removal = await call();
        return removal.list;
      }, { touches: "all" });
      return saved && removal ? removal.removed : null;
    },
    [save]
  );

  const addRecipes = useCallback(
    async (recipeIds: string[]) => {
      let result: BatchShoppingResult | undefined;
      const saved = await save(async () => {
        result = await shoppingApi.addRecipesToList(recipeIds);
        return result.list;
      });
      return saved && result ? result.added : null;
    },
    [save]
  );

  const toggleItems = useCallback(
    (ids: string[], checked: boolean) =>
      save(() => shoppingApi.checkItems(ids, checked), {
        change: (current) => withItemsChecked(current, ids, checked),
        touches: ids,
        key: `check:${ids.join()}`,
      }),
    [save]
  );

  const setServings = useCallback(
    (groupId: string, amountMultiplier: number) =>
      save(() => shoppingApi.setGroupServings(groupId, amountMultiplier), {
        change: (current) => withGroupMultiplier(current, groupId, amountMultiplier),
        touches: [groupId],
        key: `servings:${groupId}`,
      }),
    [save]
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
      toggleItems,
      addRecipe: (recipeId, amountMultiplier, ingredientIds) => save(() => shoppingApi.addRecipeToList(recipeId, amountMultiplier, ingredientIds)),
      addRecipes,
      takeBackRecipes: (added) => save(() => shoppingApi.takeBackRecipes(added)),
      addItem: (input) => save(() => shoppingApi.addManualItem(input)),
      editItem: (itemId, input) => save(() => shoppingApi.editManualItem(itemId, input), { touches: [itemId] }),
      setServings,
      removeRecipe: (groupId) => remove(() => shoppingApi.removeGroup(groupId)),
      removeItem: (itemId) => remove(() => shoppingApi.removeItem(itemId)),
      clearChecked: () => remove(() => shoppingApi.clearChecked()),
      clearAll: () => remove(() => shoppingApi.clearList()),
      restore: (removed) => save(() => shoppingApi.restoreRemoved(removed)),
    }),
    [list, isListLoading, isError, retry, toggleItems, addRecipes, save, setServings, remove]
  );
}
