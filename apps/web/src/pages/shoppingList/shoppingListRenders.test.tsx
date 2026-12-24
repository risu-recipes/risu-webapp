import type { ShoppingItem, ShoppingList as ShoppingListData } from "@risu/shared/shopping";
import type { ComponentProps } from "react";
import type { LiveHandlers } from "@/hooks/useLiveEvents";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LiveProvider } from "@/contexts/liveContext";
import { ShoppingListProvider } from "@/contexts/shoppingListContext";
import { ShoppingList } from "./shoppingList";

const mocks = vi.hoisted(() => ({
  auth: { user: { id: "u1", units: "original" }, userLoggedIn: true, isLoading: false, refresh: () => {} },
  live: {} as LiveHandlers,
  getShoppingList: vi.fn(),
  checkItems: vi.fn(),
  // Every row draws one checkbox
  rows: [] as string[],
}));

vi.mock("@/contexts/authContext", () => ({ useAuth: () => mocks.auth }));
vi.mock("@/api/notifications", () => ({ getUnreadCount: () => new Promise(() => {}) }));
vi.mock("@/api/instance", () => ({ getInstance: () => new Promise(() => {}) }));
vi.mock("@/api/shoppingList", () => ({ getShoppingList: mocks.getShoppingList, checkItems: mocks.checkItems }));
vi.mock("@/hooks/useLiveEvents", () => ({
  useLiveEvents: (handlers: LiveHandlers) => {
    mocks.live = handlers;
  },
}));
vi.mock("@heroui/react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@heroui/react")>();
  const Checkbox = (props: ComponentProps<typeof actual.Checkbox>) => {
    mocks.rows.push(props["aria-label"] ?? "");
    return <actual.Checkbox {...props} />;
  };
  return { ...actual, Checkbox: Object.assign(Checkbox, actual.Checkbox) };
});

const item = (id: string, name: string, listRecipeId: string | null, checked: boolean): ShoppingItem =>
  ({ id, listRecipeId, ingredientId: null, name, amount: 100, unit: "g", scales: true, checked, position: 0, food: null });

/** A new object with every call, like the answers of the server: 40 recipe items and 20 typed in by hand */
const makeList = (version: number, checked: string[] = []): ShoppingListData => ({
  id: "l1",
  version,
  household: null,
  recipes: ["g1", "g2"].map((id) => ({
    id,
    recipeId: `r-${id}`,
    recipeTitle: id,
    amountMultiplier: 1,
    amountsTo: { amount: 2, unit: "" },
    position: 0,
    addedAt: "",
    partial: false,
    items: Array.from({ length: 20 }, (_, index) => item(`${id}-${index}`, `Food ${id}-${index}`, id, checked.includes(`${id}-${index}`))),
  })),
  manual: Array.from({ length: 20 }, (_, index) => item(`m-${index}`, `Thing ${index}`, null, false)),
});

describe.each(["recipes", "merged"])("shopping list renders, %s", (mode) => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    mocks.getShoppingList.mockResolvedValue(makeList(1));
  });

  it("draws no other row for a tick, its answer and its live event, and does not load the list for it", async () => {
    render(<MemoryRouter><LiveProvider><ShoppingListProvider><ShoppingList /></ShoppingListProvider></LiveProvider></MemoryRouter>);
    if (mode === "merged") await userEvent.click(await screen.findByRole("radio", { name: "Merged" }));
    const box = await screen.findByRole("checkbox", { name: /^Food g1-3 / });
    expect(screen.getAllByRole("checkbox")).toHaveLength(60);
    let answer: (list: ShoppingListData) => void = () => {};
    mocks.checkItems.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    mocks.getShoppingList.mockClear().mockResolvedValue(makeList(2, ["g1-3"]));
    mocks.rows = [];

    await userEvent.click(box);
    // The server tells every device, this one included, before it answers
    await act(async () => mocks.live.changed?.({ id: "1", topic: "user:u1", type: "changed", payload: { resource: "shoppingList", version: 2 } }));
    await act(async () => answer(makeList(2, ["g1-3"])));

    expect(screen.queryByRole("checkbox", { name: /^Food g1-3 / })).toBeNull();
    expect(mocks.rows).toEqual([]);
    expect(mocks.getShoppingList).not.toHaveBeenCalled();
  });
});
