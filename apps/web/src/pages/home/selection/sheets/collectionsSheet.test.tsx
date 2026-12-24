import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeOverview } from "@/test/recipeFixtures";
import { renderWithProviders } from "@/test/renderWithProviders";
import { SelectionBar } from "../selectionBar";

const mocks = vi.hoisted(() => ({
  api: { listCollectionContents: vi.fn(), changeRecipeCollections: vi.fn() },
  deleteCollection: vi.fn(),
  undoToast: vi.fn(),
}));

vi.mock("@/api/recipeBatch", () => mocks.api);
vi.mock("@/api/collections", () => ({ deleteCollection: mocks.deleteCollection }));
vi.mock("@/hooks/useCategories", () => ({ useCategories: () => [] }));
vi.mock("@/contexts/shoppingListContext", () => ({ useShoppingList: () => ({}) }));
vi.mock("@/hooks/useLabels", () => ({ useLabels: () => ({ labels: [] }) }));
vi.mock("@/utils/undoToast", () => ({ undoToast: mocks.undoToast }));

const recipes = ["soup", "stew", "cake"].map((id) => makeOverview({ id }));
const selection = { isSelecting: true, selected: recipes, isSelected: () => true, isAllSelected: false, start: vi.fn(), end: vi.fn(), toggle: vi.fn(), toggleAll: vi.fn() };

const reload = vi.fn();
const box = (name: RegExp) => screen.getByRole<HTMLInputElement>("checkbox", { name });
const press = (name: string) => userEvent.click(screen.getByRole("button", { name }));
const openSheet = () => {
  renderWithProviders(<SelectionBar selection={selection} viewerId="u1" reload={reload} />);
  return press("Collections");
};

describe("the collections of several recipes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.api.listCollectionContents.mockResolvedValue([
      { id: "k1", name: "Weekdays", visibility: "private", recipeIds: ["cake", "soup", "stew", "other"] },
      { id: "k2", name: "Guests", visibility: "public", recipeIds: ["stew"] },
    ]);
  });

  it("shows how many are in each and changes only the others", async () => {
    mocks.api.changeRecipeCollections.mockResolvedValue({ created: [], added: [{ id: "k2", recipeIds: ["soup", "cake"] }], removed: [{ id: "k1", recipeIds: ["soup", "stew", "cake"], positions: [1, 2, 0] }] });
    await openSheet();
    await screen.findByText("All 3");
    expect([box(/Weekdays/).checked, box(/Guests/).indeterminate]).toEqual([true, true]);
    expect(screen.getByText("1 of 3")).toBeTruthy();
    await userEvent.click(box(/Weekdays/));
    await userEvent.click(box(/Guests/));
    await press("Apply");
    await waitFor(() => expect(mocks.undoToast).toHaveBeenCalledWith("Collections of 3 recipes changed", expect.any(Function)));
    expect(mocks.api.changeRecipeCollections).toHaveBeenCalledWith({ create: [], add: [{ id: "k2", recipeIds: ["soup", "cake"] }], remove: [{ id: "k1", recipeIds: ["soup", "stew", "cake"] }] });
    // Taken back to where they were in the collection
    mocks.undoToast.mock.calls[0]![1]();
    expect(mocks.api.changeRecipeCollections).toHaveBeenLastCalledWith({
      add: [{ id: "k1", recipeIds: ["soup", "stew", "cake"], positions: [1, 2, 0] }],
      remove: [{ id: "k2", recipeIds: ["soup", "cake"] }],
    });
    expect(mocks.deleteCollection).not.toHaveBeenCalled();
  });

  it("makes a new collection only with Apply, and deletes it when taken back", async () => {
    mocks.api.changeRecipeCollections.mockResolvedValue({ created: [{ id: "k3", name: "Feast" }], added: [], removed: [] });
    await openSheet();
    await userEvent.click(await screen.findByRole("button", { name: "New collection" }));
    await userEvent.type(screen.getByRole("textbox"), "Feast{Enter}");
    expect((await screen.findByRole<HTMLInputElement>("checkbox", { name: /Feast/ })).checked).toBe(true);
    expect(mocks.api.changeRecipeCollections).not.toHaveBeenCalled();
    await press("Apply");
    await waitFor(() => expect(mocks.undoToast).toHaveBeenCalled());
    expect(mocks.api.changeRecipeCollections).toHaveBeenCalledWith({ create: [{ name: "Feast", recipeIds: ["soup", "stew", "cake"] }], add: [], remove: [] });
    mocks.undoToast.mock.calls[0]![1]();
    await waitFor(() => expect(mocks.deleteCollection).toHaveBeenCalledWith("k3"));
  });

  it("makes the collection whose name still stands in the field with Apply, too", async () => {
    mocks.api.changeRecipeCollections.mockResolvedValue({ created: [{ id: "k3", name: "Feast" }], added: [], removed: [] });
    await openSheet();
    await userEvent.click(await screen.findByRole("button", { name: "New collection" }));
    await userEvent.type(screen.getByRole("textbox"), " Feast ");
    await press("Apply");
    await waitFor(() => expect(mocks.api.changeRecipeCollections).toHaveBeenCalledWith({ create: [{ name: "Feast", recipeIds: ["soup", "stew", "cake"] }], add: [], remove: [] }));
  });

  it("keeps the new collection when taking back the rest is refused", async () => {
    mocks.api.changeRecipeCollections
      .mockResolvedValueOnce({ created: [{ id: "k3", name: "Feast" }], added: [{ id: "k2", recipeIds: ["soup", "cake"] }], removed: [] })
      .mockRejectedValueOnce(new Error("refused"));
    await openSheet();
    await userEvent.click(await screen.findByRole("checkbox", { name: /Guests/ }));
    await userEvent.click(screen.getByRole("button", { name: "New collection" }));
    await userEvent.type(screen.getByRole("textbox"), "Feast{Enter}");
    await press("Apply");
    await waitFor(() => expect(mocks.undoToast).toHaveBeenCalled());
    mocks.undoToast.mock.calls[0]![1]();
    // The list is loaded again once the undo has ended, also when it failed
    await waitFor(() => expect(reload).toHaveBeenCalledTimes(2));
    expect(mocks.api.changeRecipeCollections).toHaveBeenCalledTimes(2);
    expect(mocks.deleteCollection).not.toHaveBeenCalled();
  });

  it("offers to load the collections again when that failed", async () => {
    mocks.api.listCollectionContents.mockRejectedValueOnce(new Error("offline"));
    await openSheet();
    await userEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Weekdays")).toBeTruthy();
  });
});
