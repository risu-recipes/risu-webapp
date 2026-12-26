import type { ShoppingItem, ShoppingList, ShoppingRecipeGroup } from "@risu/shared/shopping";
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "../api/client";
import { useShoppingListState } from "./useShoppingListState";

const mocks = vi.hoisted(() => ({
  auth: {} as { user: { id: string; units?: string } | null; isLoading: boolean },
  live: { shoppingListVersion: 0, shoppingListResyncs: 0, membership: 0 },
  api: {
    getShoppingList: vi.fn(),
    addRecipeToList: vi.fn(),
    addRecipesToList: vi.fn(),
    takeBackRecipes: vi.fn(),
    setGroupServings: vi.fn(),
    removeGroup: vi.fn(),
    checkItems: vi.fn(),
    clearChecked: vi.fn(),
    restoreRemoved: vi.fn(),
    addManualItem: vi.fn(),
    removeItem: vi.fn(),
    editManualItem: vi.fn(),
    clearList: vi.fn(),
  },
  toast: { danger: vi.fn() },
}));

vi.mock("../contexts/authContext", () => ({ useAuth: () => mocks.auth }));
vi.mock("../contexts/liveContext", () => ({ useLive: () => mocks.live }));
vi.mock("../api/shoppingList", () => mocks.api);
vi.mock("@heroui/react", () => ({ toast: mocks.toast }));

const item = (id: string, checked = false): ShoppingItem => ({
  id,
  listRecipeId: "g1",
  ingredientId: null,
  name: id,
  amount: 1,
  unit: "",
  scales: true,
  checked,
  position: 0,
  food: null,
});

const group = (items: ShoppingItem[]): ShoppingRecipeGroup => ({
  id: "g1",
  recipeId: "r1",
  recipeTitle: "Soup",
  amountMultiplier: 1,
  amountsTo: { amount: 2, unit: "" },
  position: 0,
  addedAt: "2026-01-01T00:00:00.000Z",
  partial: false,
  items,
});

const list = (version: number, items = [item("a"), item("b")]): ShoppingList => ({
  id: "l1",
  version,
  household: null,
  recipes: [group(items)],
  manual: [],
});

const checkedIds = (state: ShoppingList | null) =>
  state?.recipes.flatMap((g) => g.items.filter((i) => i.checked).map((i) => i.id));

describe("useShoppingListState", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.auth.user = { id: "u1" };
    mocks.auth.isLoading = false;
    mocks.live.shoppingListVersion = 0;
    mocks.live.shoppingListResyncs = 0;
    mocks.live.membership = 0;
    mocks.api.getShoppingList.mockResolvedValue(list(1));
  });

  it("loads the list of the signed-in user", async () => {
    const { result } = renderHook(() => useShoppingListState());
    expect(result.current.isLoading).toBe(true);
    await waitFor(() => expect(result.current.list?.version).toBe(1));
    expect(result.current.isLoading).toBe(false);
  });

  it("adds several recipes, answers what is new and takes it off again", async () => {
    const added = { groupIds: ["g1"], itemIds: [] };
    mocks.api.addRecipesToList.mockResolvedValue({ list: list(2), added });
    mocks.api.takeBackRecipes.mockResolvedValue(list(3, []));
    const { result } = renderHook(() => useShoppingListState());
    await waitFor(() => expect(result.current.list?.version).toBe(1));
    await act(async () => expect(await result.current.addRecipes(["r1", "r2"])).toEqual(added));
    expect([mocks.api.addRecipesToList.mock.calls, result.current.list?.version]).toEqual([[[["r1", "r2"]]], 2]);
    await act(async () => expect(await result.current.takeBackRecipes(added)).toBe(true));
    expect([mocks.api.takeBackRecipes.mock.calls, result.current.list?.version]).toEqual([[[added]], 3]);
    mocks.api.addRecipesToList.mockRejectedValue(new Error("offline"));
    await act(async () => expect(await result.current.addRecipes(["r1"])).toBeNull());
    expect(mocks.toast.danger).toHaveBeenCalled();
  });

  it("keeps the same state object while nothing changed", async () => {
    const { result, rerender } = renderHook(() => useShoppingListState());
    await waitFor(() => expect(result.current.list?.version).toBe(1));
    const before = result.current;
    rerender();
    expect(result.current).toBe(before);
  });

  it("has no list for visitors and does not call the API", async () => {
    mocks.auth.user = null;
    const { result } = renderHook(() => useShoppingListState());
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.list).toBeNull();
    expect(mocks.api.getShoppingList).not.toHaveBeenCalled();
  });

  it("waits for the sign-in state before loading", () => {
    mocks.auth.isLoading = true;
    renderHook(() => useShoppingListState());
    expect(mocks.api.getShoppingList).not.toHaveBeenCalled();
  });

  it("checks items at once and keeps the answer of the server", async () => {
    let answer!: (value: ShoppingList) => void;
    mocks.api.checkItems.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const { result } = renderHook(() => useShoppingListState());
    await waitFor(() => expect(result.current.list).not.toBeNull());

    let saved!: Promise<boolean>;
    act(() => {
      saved = result.current.toggleItems(["a"], true);
    });
    expect(checkedIds(result.current.list)).toEqual(["a"]);
    expect(mocks.api.checkItems).toHaveBeenCalledWith(["a"], true);

    await act(async () => {
      answer(list(2, [item("a", true), item("b")]));
      expect(await saved).toBe(true);
    });
    expect(result.current.list?.version).toBe(2);
    expect(checkedIds(result.current.list)).toEqual(["a"]);
  });

  it("never goes back to an older list than it has", async () => {
    mocks.api.checkItems.mockResolvedValue(list(5, [item("a", true), item("b")]));
    const { result } = renderHook(() => useShoppingListState());
    await waitFor(() => expect(result.current.list).not.toBeNull());
    await act(() => result.current.toggleItems(["a"], true));
    expect(result.current.list?.version).toBe(5);

    mocks.api.checkItems.mockResolvedValue(list(3, [item("a"), item("b")]));
    await act(() => result.current.toggleItems(["a"], false));
    expect(result.current.list?.version).toBe(5);
  });

  it("shows a toast, drops the change and loads again when saving fails", async () => {
    mocks.api.checkItems.mockRejectedValue(new ApiRequestError(0, "network", "offline"));
    const { result } = renderHook(() => useShoppingListState());
    await waitFor(() => expect(result.current.list).not.toBeNull());
    let saved = true;
    await act(async () => {
      saved = await result.current.toggleItems(["a"], true);
    });
    expect(saved).toBe(false);
    expect(mocks.toast.danger).toHaveBeenCalledWith("No connection. Check your internet and try again.");
    await waitFor(() => expect(mocks.api.getShoppingList).toHaveBeenCalledTimes(2));
    expect(checkedIds(result.current.list)).toEqual([]);
  });

  describe("with two ticks still being saved", () => {
    type Answer = { resolve: (list: ShoppingList) => void; reject: (error: Error) => void };

    /** Ticks a, then b; neither request is answered yet */
    async function tickBoth() {
      const answers: Answer[] = [];
      mocks.api.checkItems.mockImplementation(() => new Promise((resolve, reject) => answers.push({ resolve, reject })));
      const view = renderHook(() => useShoppingListState());
      await waitFor(() => expect(view.result.current.list).not.toBeNull());
      act(() => void view.result.current.toggleItems(["a"], true));
      act(() => void view.result.current.toggleItems(["b"], true));
      expect(checkedIds(view.result.current.list)).toEqual(["a", "b"]);
      return { ...view, first: answers[0], second: answers[1], checked: () => checkedIds(view.result.current.list) };
    }
    const onlyA = list(2, [item("a", true), item("b")]);
    const both = list(3, [item("a", true), item("b", true)]);

    it("keeps the second one when the answer to the first does not know it yet", async () => {
      const { result, first, second, checked } = await tickBoth();
      await act(async () => first.resolve(onlyA));
      expect(checked()).toEqual(["a", "b"]);
      await act(async () => second.resolve(both));
      expect(checked()).toEqual(["a", "b"]);
      expect(result.current.list?.version).toBe(3);
    });

    it("keeps both when the answers come in the other order", async () => {
      const { result, first, second, checked } = await tickBoth();
      await act(async () => second.resolve(both));
      expect(checked()).toEqual(["a", "b"]);
      await act(async () => first.resolve(onlyA));
      expect(checked()).toEqual(["a", "b"]);
      expect(result.current.list?.version).toBe(3);
    });

    it("takes back only the one that failed", async () => {
      const { first, second, checked } = await tickBoth();
      await act(async () => first.reject(new ApiRequestError(0, "network", "offline")));
      expect(checked()).toEqual(["b"]);
      expect(mocks.toast.danger).toHaveBeenCalledTimes(1);
      await act(async () => second.resolve(list(2, [item("a"), item("b", true)])));
      expect(checked()).toEqual(["b"]);
    });

    it("keeps the first one when the second fails", async () => {
      const { first, second, checked } = await tickBoth();
      await act(async () => second.reject(new ApiRequestError(0, "network", "offline")));
      expect(checked()).toEqual(["a"]);
      await act(async () => first.resolve(onlyA));
      expect(checked()).toEqual(["a"]);
    });

    it("does not load the list for its own changes, whose events come before the answers", async () => {
      const { rerender, first, second, checked } = await tickBoth();
      mocks.live.shoppingListVersion = 3;
      rerender();
      await act(async () => first.resolve(onlyA));
      await act(async () => second.resolve(both));
      expect(checked()).toEqual(["a", "b"]);
      expect(mocks.api.getShoppingList).toHaveBeenCalledTimes(1);
    });

    it("shows what another device changed in between once both are saved, with both still ticked", async () => {
      const { result, rerender, first, second, checked } = await tickBoth();
      mocks.api.getShoppingList.mockResolvedValue(list(4, [item("a", true), item("b", true), item("c", true)]));
      mocks.live.shoppingListVersion = 4;
      rerender();
      await act(async () => first.resolve(onlyA));
      expect(mocks.api.getShoppingList).toHaveBeenCalledTimes(1);
      await act(async () => second.resolve(both));
      expect(mocks.api.getShoppingList).toHaveBeenCalledTimes(2);
      expect(checked()).toEqual(["a", "b", "c"]);
      expect(result.current.list?.version).toBe(4);
    });

    it("does not load what another device changed when the answers bring it", async () => {
      const { rerender, first, second, checked } = await tickBoth();
      mocks.live.shoppingListVersion = 4;
      rerender();
      await act(async () => first.resolve(onlyA));
      await act(async () => second.resolve(list(4, [item("a", true), item("b", true), item("c", true)])));
      expect(checked()).toEqual(["a", "b", "c"]);
      expect(mocks.api.getShoppingList).toHaveBeenCalledTimes(1);
    });

    it("shows what another device changed when saving fails", async () => {
      const { rerender, first, second, checked } = await tickBoth();
      mocks.api.getShoppingList.mockResolvedValue(list(3, [item("a", true), item("b"), item("c", true)]));
      mocks.live.shoppingListVersion = 3;
      rerender();
      await act(async () => first.resolve(onlyA));
      await act(async () => second.reject(new ApiRequestError(0, "network", "offline")));
      expect(checked()).toEqual(["a", "c"]);
    });

    it("shows an item as left when it was ticked and unticked again", async () => {
      const { result, first, checked } = await tickBoth();
      act(() => void result.current.toggleItems(["a"], false));
      expect(checked()).toEqual(["b"]);
      await act(async () => first.resolve(onlyA));
      expect(checked()).toEqual(["b"]);
    });
  });

  describe("with changes of the same item on a weak connection", () => {
    type Answer = { resolve: (value: unknown) => void; reject: (error: Error) => void };

    async function start() {
      const answers: Answer[] = [];
      const wait = () => new Promise((resolve, reject) => answers.push({ resolve, reject }));
      mocks.api.checkItems.mockImplementation(wait);
      mocks.api.setGroupServings.mockImplementation(wait);
      mocks.api.clearChecked.mockImplementation(wait);
      const { result } = renderHook(() => useShoppingListState());
      await waitFor(() => expect(result.current.list).not.toBeNull());
      const toggle = (id: string, checked: boolean) => act(() => void result.current.toggleItems([id], checked));
      return { result, answers, toggle, checked: () => checkedIds(result.current.list), sent: () => mocks.api.checkItems.mock.calls };
    }

    it("sends the second once the first is answered, and does not hold up other items", async () => {
      const { answers, toggle, checked, sent } = await start();
      toggle("a", true);
      toggle("a", false);
      toggle("b", true);
      expect(sent()).toEqual([[["a"], true], [["b"], true]]);
      expect(checked()).toEqual(["b"]);
      await act(async () => answers[0].resolve(list(2, [item("a", true), item("b")])));
      expect(sent()[2]).toEqual([["a"], false]);
      expect(checked()).toEqual(["b"]);
      await act(async () => answers[1].resolve(list(3, [item("a", true), item("b", true)])));
      await act(async () => answers[2].resolve(list(4, [item("a"), item("b", true)])));
      expect(checked()).toEqual(["b"]);
    });

    it("sends only the last of several that wait", async () => {
      const { result, answers } = await start();
      const saved: Promise<boolean>[] = [];
      act(() => {
        for (const servings of [2, 3, 4, 5]) saved.push(result.current.setServings("g1", servings));
      });
      expect(result.current.list?.recipes[0].amountMultiplier).toBe(5);
      await act(async () => answers[0].resolve(list(2)));
      expect(mocks.api.setGroupServings.mock.calls).toEqual([["g1", 2], ["g1", 5]]);
      expect(result.current.list?.recipes[0].amountMultiplier).toBe(5);
      await act(async () => answers[1].resolve(list(3)));
      expect(await Promise.all(saved)).toEqual([true, true, true, true]);
    });

    it("sends the second also when the first fails", async () => {
      const { answers, toggle, sent } = await start();
      toggle("a", true);
      toggle("a", false);
      await act(async () => answers[0].reject(new ApiRequestError(0, "network", "offline")));
      expect(sent()).toEqual([[["a"], true], [["a"], false]]);
    });

    it("clears the ticked items once every tick has arrived", async () => {
      const { result, answers, toggle } = await start();
      toggle("a", true);
      act(() => void result.current.clearChecked());
      expect(mocks.api.clearChecked).not.toHaveBeenCalled();
      await act(async () => answers[0].resolve(list(2, [item("a", true), item("b")])));
      expect(mocks.api.clearChecked).toHaveBeenCalledTimes(1);
    });
  });

  it("keeps the list on screen when a save and the reload after it both fail", async () => {
    const { result } = renderHook(() => useShoppingListState());
    await waitFor(() => expect(result.current.list?.version).toBe(1));
    mocks.api.checkItems.mockRejectedValue(new ApiRequestError(0, "network", "offline"));
    mocks.api.getShoppingList.mockRejectedValue(new ApiRequestError(0, "network", "offline"));
    await act(() => result.current.toggleItems(["a"], true));
    await waitFor(() => expect(mocks.api.getShoppingList).toHaveBeenCalledTimes(2));
    expect(result.current.list?.version).toBe(1);
    expect(result.current.isError).toBe(false);
    expect(result.current.isLoading).toBe(false);
  });

  it("loads again when the connection comes back", async () => {
    const { result } = renderHook(() => useShoppingListState());
    await waitFor(() => expect(result.current.list?.version).toBe(1));
    mocks.api.getShoppingList.mockResolvedValue(list(2));
    act(() => {
      window.dispatchEvent(new Event("online"));
    });
    await waitFor(() => expect(result.current.list?.version).toBe(2));
  });

  it("loads again when another device changed the list", async () => {
    const { result, rerender } = renderHook(() => useShoppingListState());
    await waitFor(() => expect(result.current.list?.version).toBe(1));
    mocks.api.getShoppingList.mockResolvedValue(list(4));
    mocks.live.shoppingListVersion = 4;
    rerender();
    await waitFor(() => expect(result.current.list?.version).toBe(4));
  });

  it("loads again when a change was announced that the first load did not know yet", async () => {
    let resolveFirst: (list: ShoppingList) => void = () => {};
    mocks.api.getShoppingList.mockReturnValueOnce(new Promise((resolve) => (resolveFirst = resolve))).mockResolvedValue(list(3));
    const { result, rerender } = renderHook(() => useShoppingListState());
    mocks.live.shoppingListVersion = 3;
    rerender();
    expect(mocks.api.getShoppingList).toHaveBeenCalledTimes(1);
    await act(async () => resolveFirst(list(2)));
    expect(result.current.list?.version).toBe(3);
    expect(mocks.api.getShoppingList).toHaveBeenCalledTimes(2);
  });

  it("asks once, not for ever, when the list cannot be loaded again", async () => {
    const { result, rerender } = renderHook(() => useShoppingListState());
    await waitFor(() => expect(result.current.list?.version).toBe(1));
    mocks.api.getShoppingList.mockRejectedValue(new ApiRequestError(0, "network", "offline"));
    mocks.live.shoppingListVersion = 4;
    rerender();
    await act(async () => {});
    expect(result.current.list?.version).toBe(1);
    expect(mocks.api.getShoppingList).toHaveBeenCalledTimes(2);
  });

  it("keeps the list on screen while it loads after a reconnect, and takes over one of another household", async () => {
    const { result, rerender } = renderHook(() => useShoppingListState());
    await waitFor(() => expect(result.current.list?.version).toBe(1));
    mocks.api.checkItems.mockResolvedValue(list(5, [item("a", true), item("b")]));
    await act(() => result.current.toggleItems(["a"], true));
    mocks.api.getShoppingList.mockResolvedValue({ ...list(2), id: "l2" });
    mocks.live.shoppingListResyncs = 1;
    rerender();
    expect(result.current.list?.version).toBe(5);
    expect(result.current.isLoading).toBe(false);
    await waitFor(() => expect(result.current.list?.id).toBe("l2"));
  });

  it("shows the list of the new household even when its version is lower", async () => {
    mocks.api.addRecipeToList.mockResolvedValue(list(5));
    const { result, rerender } = renderHook(() => useShoppingListState());
    await waitFor(() => expect(result.current.list).not.toBeNull());
    await act(async () => {
      await result.current.addRecipe("r1", 1);
    });
    expect(result.current.list?.version).toBe(5);
    mocks.api.getShoppingList.mockResolvedValue(list(2));
    mocks.live.membership = 1;
    rerender();
    await waitFor(() => expect(result.current.list?.version).toBe(2));
  });

  it("loads the list of the new household once, whose versions start over", async () => {
    mocks.live.shoppingListVersion = 1;
    const { result, rerender } = renderHook(() => useShoppingListState());
    await waitFor(() => expect(result.current.list?.version).toBe(1));
    mocks.api.getShoppingList.mockResolvedValue(list(3));
    mocks.live.shoppingListVersion = 0;
    mocks.live.membership = 1;
    rerender();
    await waitFor(() => expect(result.current.list?.version).toBe(3));
    expect(mocks.api.getShoppingList).toHaveBeenCalledTimes(2);
  });

  it("adds a recipe and changes its servings through the API", async () => {
    mocks.api.addRecipeToList.mockResolvedValue(list(2));
    mocks.api.setGroupServings.mockResolvedValue(list(3));
    const { result } = renderHook(() => useShoppingListState());
    await waitFor(() => expect(result.current.list).not.toBeNull());
    await act(async () => {
      expect(await result.current.addRecipe("r1", 2)).toBe(true);
      expect(await result.current.setServings("g1", 3)).toBe(true);
    });
    expect(mocks.api.addRecipeToList).toHaveBeenCalledWith("r1", 2, undefined);
    expect(mocks.api.setGroupServings).toHaveBeenCalledWith("g1", 3);
    expect(result.current.list?.version).toBe(3);
  });

  it("shows new servings at once", async () => {
    let answer!: (value: ShoppingList) => void;
    mocks.api.setGroupServings.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const { result } = renderHook(() => useShoppingListState());
    await waitFor(() => expect(result.current.list).not.toBeNull());
    let saved!: Promise<boolean>;
    act(() => {
      saved = result.current.setServings("g1", 3);
    });
    expect(result.current.list?.recipes[0].amountMultiplier).toBe(3);
    await act(async () => {
      answer({ ...list(2), recipes: [{ ...group([item("a")]), amountMultiplier: 3 }] });
      await saved;
    });
    expect(result.current.list?.version).toBe(2);
  });

  it("adds a manual item and removes one with a way back", async () => {
    const manual = { ...item("m1"), listRecipeId: null };
    const removed = { recipes: [], items: [manual] };
    mocks.api.addManualItem.mockResolvedValue({ ...list(2), manual: [manual] });
    mocks.api.removeItem.mockResolvedValue({ list: list(3), removed });
    const { result } = renderHook(() => useShoppingListState());
    await waitFor(() => expect(result.current.list).not.toBeNull());
    await act(async () => {
      expect(await result.current.addItem({ name: "m1", amount: null, unit: "" })).toBe(true);
    });
    expect(mocks.api.addManualItem).toHaveBeenCalledWith({ name: "m1", amount: null, unit: "" });
    expect(result.current.list?.manual).toHaveLength(1);
    let took: unknown;
    await act(async () => {
      took = await result.current.removeItem("m1");
    });
    expect(took).toEqual(removed);
    expect(result.current.list?.manual).toEqual([]);
  });

  it("edits a manual item and shows the saved list", async () => {
    const manual = { ...item("m1"), listRecipeId: null, name: "Milk" };
    mocks.api.editManualItem.mockResolvedValue({ ...list(2), manual: [{ ...manual, name: "Oat milk" }] });
    const { result } = renderHook(() => useShoppingListState());
    await waitFor(() => expect(result.current.list).not.toBeNull());
    await act(async () => {
      expect(await result.current.editItem("m1", { name: "Oat milk", amount: null, unit: "" })).toBe(true);
    });
    expect(mocks.api.editManualItem).toHaveBeenCalledWith("m1", { name: "Oat milk", amount: null, unit: "" });
    expect(result.current.list?.manual.map((entry) => entry.name)).toEqual(["Oat milk"]);
  });

  it("clears the list and answers what to put back", async () => {
    const removed = { recipes: [group([item("a")])], items: [] };
    mocks.api.clearList.mockResolvedValue({ list: { ...list(2), recipes: [], manual: [] }, removed });
    const { result } = renderHook(() => useShoppingListState());
    await waitFor(() => expect(result.current.list).not.toBeNull());
    let took: unknown;
    await act(async () => {
      took = await result.current.clearAll();
    });
    expect(took).toEqual(removed);
    expect(result.current.list?.recipes).toEqual([]);
  });

  it("answers what a removal took out, to undo it", async () => {
    const removed = { recipes: [{ ...group([item("a")]), planEntryIds: ["e1"] }], items: [] };
    mocks.api.removeGroup.mockResolvedValue({ list: { ...list(2), recipes: [] }, removed });
    mocks.api.restoreRemoved.mockResolvedValue(list(3));
    const { result } = renderHook(() => useShoppingListState());
    await waitFor(() => expect(result.current.list).not.toBeNull());

    let took: unknown;
    await act(async () => {
      took = await result.current.removeRecipe("g1");
    });
    expect(took).toEqual(removed);
    expect(result.current.list?.recipes).toEqual([]);

    await act(async () => {
      expect(await result.current.restore(removed)).toBe(true);
    });
    expect(mocks.api.restoreRemoved).toHaveBeenCalledWith(removed);
    expect(result.current.list?.recipes).toHaveLength(1);
  });

  it("answers null when a removal fails", async () => {
    mocks.api.clearChecked.mockRejectedValue(new ApiRequestError(0, "network", "offline"));
    const { result } = renderHook(() => useShoppingListState());
    await waitFor(() => expect(result.current.list).not.toBeNull());
    let took: unknown = "unset";
    await act(async () => {
      took = await result.current.clearChecked();
    });
    expect(took).toBeNull();
    expect(mocks.toast.danger).toHaveBeenCalled();
  });
});
