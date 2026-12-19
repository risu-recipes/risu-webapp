import type { ShoppingItem, ShoppingList, ShoppingRecipeGroup } from "@risu/shared/shopping";
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useShoppingListState } from "./useShoppingListState";

const mocks = vi.hoisted(() => ({
  auth: {} as { user: { id: string; units?: string } | null; isLoading: boolean },
  live: { shoppingListVersion: 0, membership: 0 },
  api: {
    getShoppingList: vi.fn(),
    addRecipeToList: vi.fn(),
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
});

const group = (items: ShoppingItem[]): ShoppingRecipeGroup => ({
  id: "g1",
  recipeId: "r1",
  recipeTitle: "Soup",
  amountMultiplier: 1,
  amountsTo: { amount: 2, unit: "" },
  position: 0,
  addedAt: "2026-01-01T00:00:00.000Z",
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
    mocks.live.membership = 0;
    mocks.api.getShoppingList.mockResolvedValue(list(1));
  });

  it("loads the list of the signed-in user", async () => {
    const { result } = renderHook(() => useShoppingListState());
    expect(result.current.isLoading).toBe(true);
    await waitFor(() => expect(result.current.list?.version).toBe(1));
    expect(result.current.isLoading).toBe(false);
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
    mocks.api.checkItems.mockRejectedValue(new Error("offline"));
    const { result } = renderHook(() => useShoppingListState());
    await waitFor(() => expect(result.current.list).not.toBeNull());
    let saved = true;
    await act(async () => {
      saved = await result.current.toggleItems(["a"], true);
    });
    expect(saved).toBe(false);
    expect(mocks.toast.danger).toHaveBeenCalledWith("Couldn't save your shopping list");
    await waitFor(() => expect(mocks.api.getShoppingList).toHaveBeenCalledTimes(2));
    expect(checkedIds(result.current.list)).toEqual([]);
  });

  it("keeps the list on screen when a save and the reload after it both fail", async () => {
    const { result } = renderHook(() => useShoppingListState());
    await waitFor(() => expect(result.current.list?.version).toBe(1));
    mocks.api.checkItems.mockRejectedValue(new Error("offline"));
    mocks.api.getShoppingList.mockRejectedValue(new Error("offline"));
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

  it("loads the list of the new household even when the refresh key adds up to the same", async () => {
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
    expect(mocks.api.addRecipeToList).toHaveBeenCalledWith("r1", 2);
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
    const removed = { recipes: [group([item("a")])], items: [] };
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
    mocks.api.clearChecked.mockRejectedValue(new Error("offline"));
    const { result } = renderHook(() => useShoppingListState());
    await waitFor(() => expect(result.current.list).not.toBeNull());
    let took: unknown = "unset";
    await act(async () => {
      took = await result.current.clearChecked();
    });
    expect(took).toBeNull();
    expect(mocks.toast.danger).toHaveBeenCalled();
  });

  it("merges the ingredients into lines", async () => {
    const { result } = renderHook(() => useShoppingListState());
    expect(result.current.merged.lines).toEqual([]);
    await waitFor(() => expect(result.current.list).not.toBeNull());
    expect(result.current.merged.lines).toHaveLength(2);
  });
});
