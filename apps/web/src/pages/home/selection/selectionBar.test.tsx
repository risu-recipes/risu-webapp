import type { RecipeOverview } from "@/models/recipe";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "@/api/client";
import { makeCategory, makeOverview } from "@/test/recipeFixtures";
import { renderWithProviders } from "@/test/renderWithProviders";
import { SelectionBar } from "./selectionBar";

const mocks = vi.hoisted(() => ({
  api: { changeRecipeCategories: vi.fn(), changeRecipeLabels: vi.fn() },
  undoToast: vi.fn(),
  danger: vi.fn(),
  labels: [{ id: "l1", text: "Quick", color: "coral", icon: null }],
}));

vi.mock("@/api/recipeBatch", () => mocks.api);
vi.mock("@/hooks/useCategories", () => ({ useCategories: () => [makeCategory({ id: "c1", name: "Dinner" }), makeCategory({ id: "c2", name: "Lunch" }), makeCategory({ id: "c3", name: "Dessert" })] }));
vi.mock("@/contexts/shoppingListContext", () => ({ useShoppingList: () => ({}) }));
vi.mock("@/hooks/useLabels", () => ({ useLabels: () => ({ labels: mocks.labels }) }));
vi.mock("@/utils/undoToast", () => ({ undoToast: mocks.undoToast }));
vi.mock("@heroui/react", async (original) => {
  const heroui = await original<typeof import("@heroui/react")>();
  return { ...heroui, toast: Object.assign(vi.fn(), { danger: mocks.danger, success: vi.fn() }) };
});

const mia = { id: "u2", username: "mia", displayName: "Mia" };
const soup = makeOverview({ id: "soup", owner: { ...mia, id: "u1" }, categoryIds: ["c1", "c2"], labelIds: ["l1"] });
const stew = makeOverview({ id: "stew", owner: { ...mia, id: "u1" }, categoryIds: ["c1"], labelIds: [] });
const miasSaved = makeOverview({ id: "shakshuka", owner: mia, saved: true, visibility: "public", categoryIds: [], labelIds: [] });
const miasPublic = makeOverview({ id: "ramen", owner: mia, saved: false, visibility: "public", categoryIds: [], labelIds: [] });

const end = vi.fn();
const reload = vi.fn();
function renderBar(selected: RecipeOverview[]) {
  const selection = { isSelecting: true, selected, isSelected: () => true, isAllSelected: false, start: vi.fn(), end, toggle: vi.fn(), toggleAll: vi.fn() };
  return renderWithProviders(<SelectionBar selection={selection} viewerId="u1" reload={reload} />);
}

const button = (name: string) => screen.getByRole<HTMLButtonElement>("button", { name });
const box = (name: RegExp) => screen.getByRole<HTMLInputElement>("checkbox", { name });
const openSheet = async (name: string) => {
  await userEvent.click(button(name));
  return screen.findByRole("dialog", { name });
};

describe("the bar for the selected recipes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("offers only what can be done with the selected recipes", () => {
    const { unmount } = renderBar([]);
    expect([button("Categories").disabled, button("Labels").disabled]).toEqual([true, true]);
    unmount();
    renderBar([miasPublic]);
    expect([button("Categories").disabled, button("Labels").disabled]).toEqual([true, true]);
  });

  it("changes the categories of one's own recipes, sends only the changes and takes them back", async () => {
    mocks.api.changeRecipeCategories.mockResolvedValue({ added: [{ id: "c2", recipeIds: ["stew"] }], removed: [{ id: "c1", recipeIds: ["soup", "stew"] }] });
    renderBar([soup, stew, miasSaved]);
    const sheet = await openSheet("Categories");
    expect(within(sheet).getByText("For your 2 own recipes")).toBeTruthy();
    expect(box(/Dinner/).checked).toBe(true);
    expect(within(sheet).getByText("Both")).toBeTruthy();
    expect([box(/Lunch/).indeterminate, box(/Dessert/).checked]).toEqual([true, false]);
    expect(within(sheet).getByText("1 of 2")).toBeTruthy();
    expect(button("Apply").disabled).toBe(true);

    await userEvent.click(box(/Dinner/));
    await userEvent.click(box(/Lunch/));
    await userEvent.click(button("Apply"));
    await waitFor(() => expect(mocks.undoToast).toHaveBeenCalledWith("Categories of 2 recipes changed", expect.any(Function)));
    expect(mocks.api.changeRecipeCategories).toHaveBeenCalledWith({ add: [{ id: "c2", recipeIds: ["stew"] }], remove: [{ id: "c1", recipeIds: ["soup", "stew"] }] });
    expect([end.mock.calls.length, reload.mock.calls.length]).toEqual([1, 1]);

    mocks.undoToast.mock.calls[0]![1]();
    await waitFor(() => expect(reload).toHaveBeenCalledTimes(2));
    expect(mocks.api.changeRecipeCategories).toHaveBeenLastCalledWith({ add: [{ id: "c1", recipeIds: ["soup", "stew"] }], remove: [{ id: "c2", recipeIds: ["stew"] }] });
  });

  it("forgets what was tapped when the sheet is cancelled", async () => {
    renderBar([soup, stew]);
    await openSheet("Categories");
    await userEvent.click(box(/Dessert/));
    await userEvent.click(button("Cancel"));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await openSheet("Categories");
    expect(box(/Dessert/).checked).toBe(false);
    expect(mocks.api.changeRecipeCategories).not.toHaveBeenCalled();
  });

  it("puts labels on the recipes that can have them", async () => {
    mocks.api.changeRecipeLabels.mockResolvedValue({ added: [{ id: "l1", recipeIds: ["shakshuka"] }], removed: [] });
    renderBar([soup, miasSaved, miasPublic]);
    const sheet = await openSheet("Labels");
    expect(within(sheet).getByText("For 2 of the 3 recipes")).toBeTruthy();
    await userEvent.click(box(/Quick/));
    await userEvent.click(button("Apply"));
    await waitFor(() => expect(mocks.undoToast).toHaveBeenCalled());
    expect(mocks.api.changeRecipeLabels).toHaveBeenCalledWith({ add: [{ id: "l1", recipeIds: ["shakshuka"] }], remove: [] });
  });

  it("keeps the selection and the sheet when a recipe is gone, and loads the list again", async () => {
    mocks.api.changeRecipeCategories.mockRejectedValue(new ApiRequestError(404, "recipes_gone", "gone"));
    renderBar([soup, stew]);
    await openSheet("Categories");
    await userEvent.click(box(/Dessert/));
    await userEvent.click(button("Apply"));
    await waitFor(() => expect(mocks.danger).toHaveBeenCalledWith("One of these recipes is gone. Nothing was changed."));
    expect([end.mock.calls.length, reload.mock.calls.length]).toEqual([0, 1]);
    expect(box(/Dessert/).checked).toBe(true);
  });

  it("tells when taking back did not work", async () => {
    mocks.api.changeRecipeLabels.mockResolvedValueOnce({ added: [{ id: "l1", recipeIds: ["stew"] }], removed: [] }).mockRejectedValueOnce(new ApiRequestError(500, "internal", "broken"));
    renderBar([stew]);
    await openSheet("Labels");
    await userEvent.click(box(/Quick/));
    await userEvent.click(button("Apply"));
    await waitFor(() => expect(mocks.undoToast).toHaveBeenCalledWith("Labels of 1 recipe changed", expect.any(Function)));
    mocks.undoToast.mock.calls[0]![1]();
    await waitFor(() => expect(mocks.danger).toHaveBeenCalledWith("Could not take it back."));
  });
});
