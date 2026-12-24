import type { RecipeOverview } from "@/models/recipe";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeCategory, makeOverview, makeRecipe } from "@/test/recipeFixtures";
import { renderWithProviders } from "@/test/renderWithProviders";
import { SelectionBar } from "../selectionBar";

const mocks = vi.hoisted(() => ({
  api: { changeRecipeVisibility: vi.fn(), deleteRecipes: vi.fn(), readRecipes: vi.fn() },
  shopping: { addRecipes: vi.fn(), takeBackRecipes: vi.fn() },
  undoToast: vi.fn(),
  saveBlob: vi.fn(),
  toast: vi.fn(),
}));

vi.mock("@/api/recipeBatch", () => mocks.api);
vi.mock("@/contexts/shoppingListContext", () => ({ useShoppingList: () => mocks.shopping }));
vi.mock("@/hooks/useCategories", () => ({ useCategories: () => [makeCategory({ id: "c1", name: "Dinner" })] }));
vi.mock("@/hooks/useLabels", () => ({ useLabels: () => ({ labels: [] }) }));
vi.mock("@/utils/undoToast", () => ({ undoToast: mocks.undoToast }));
vi.mock("@/utils/download/saveBlob", () => ({ saveBlob: mocks.saveBlob }));
vi.mock("@heroui/react", async (original) => {
  const heroui = await original<typeof import("@heroui/react")>();
  return { ...heroui, toast: Object.assign(mocks.toast, { danger: vi.fn(), success: vi.fn() }) };
});

const mia = { id: "u2", username: "mia", displayName: "Mia" };
const soup = makeOverview({ id: "soup", title: "Soup", visibility: "private" });
const stew = makeOverview({ id: "stew", title: "Stew", visibility: "public" });
const shakshuka = makeOverview({ id: "shakshuka", title: "Shakshuka", owner: mia, saved: true, visibility: "public" });
const curry = makeOverview({ id: "curry", title: "Curry", owner: mia, visibility: "household" });

const end = vi.fn();
const reload = vi.fn();
async function openMenu(selected: RecipeOverview[]) {
  const selection = { isSelecting: true, selected, isSelected: () => true, isAllSelected: false, start: vi.fn(), end, toggle: vi.fn(), toggleAll: vi.fn() };
  renderWithProviders(<SelectionBar selection={selection} viewerId="u1" reload={reload} />);
  await userEvent.click(screen.getByRole("button", { name: "More" }));
  await screen.findByRole("dialog");
}
const row = (name: RegExp) => screen.getByRole("option", { name });
const isOff = (name: RegExp) => row(name).getAttribute("aria-disabled") === "true";

describe("the More sheet of the selected recipes", () => {
  beforeEach(() => vi.clearAllMocks());

  it("keeps the visibility to one's own recipes and deleting to one's own and the saved ones", async () => {
    await openMenu([curry]);
    expect([isOff(/shopping/), isOff(/Visibility/), isOff(/Export/), isOff(/Delete/)]).toEqual([false, true, false, true]);
  });

  it("takes other people's recipes off the saved ones, and says that instead of deleting", async () => {
    mocks.api.deleteRecipes.mockResolvedValue({ deleted: 0, unsaved: 1 });
    await openMenu([shakshuka, curry]);
    await userEvent.click(row(/Delete/));
    const dialog = await screen.findByRole("alertdialog", { name: "Remove 1 recipe from saved?" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Remove" }));
    await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith("1 recipe removed from your saved recipes"));
    expect(mocks.api.deleteRecipes).toHaveBeenCalledWith(["shakshuka"]);
  });

  it("puts all on the shopping list and takes them off again", async () => {
    const added = { groupIds: ["g1"], itemIds: [] };
    mocks.shopping.addRecipes.mockResolvedValue(added);
    await openMenu([soup, shakshuka]);
    await userEvent.click(row(/shopping/));
    await waitFor(() => expect(mocks.undoToast).toHaveBeenCalledWith("2 recipes are on the shopping list", expect.any(Function)));
    expect([mocks.shopping.addRecipes.mock.calls, end.mock.calls.length]).toEqual([[[["soup", "shakshuka"]]], 1]);
    mocks.undoToast.mock.calls[0]![1]();
    expect(mocks.shopping.takeBackRecipes).toHaveBeenCalledWith(added);
  });

  it("lets nothing else be started until the shopping list has answered", async () => {
    let answer = (_: null) => {};
    mocks.shopping.addRecipes.mockReturnValue(new Promise<null>((resolve) => (answer = resolve)));
    await openMenu([soup]);
    await userEvent.click(row(/shopping/));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    const isBlocked = (name: string) => {
      const button = screen.getByRole<HTMLButtonElement>("button", { name: new RegExp(name) });
      return button.disabled || button.getAttribute("aria-disabled") === "true";
    };
    expect(["Collections", "Categories", "More"].map(isBlocked)).toEqual([true, true, true]);
    answer(null);
    await waitFor(() => expect(["Collections", "Categories", "More"].map(isBlocked)).toEqual([false, false, false]));
  });

  it("has nothing to take back when all were on the shopping list, and stays when it failed", async () => {
    mocks.shopping.addRecipes.mockResolvedValueOnce(null).mockResolvedValueOnce({ groupIds: [], itemIds: [] });
    await openMenu([soup]);
    await userEvent.click(row(/shopping/));
    await waitFor(() => expect(reload).toHaveBeenCalled());
    expect(end).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await userEvent.click(screen.getByRole("button", { name: "More" }));
    await userEvent.click(await screen.findByRole("option", { name: /shopping/ }));
    await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith("Everything was on the shopping list already"));
    expect(mocks.undoToast).not.toHaveBeenCalled();
  });

  it("says how many recipes fit on the shopping list at once", async () => {
    await openMenu(Array.from({ length: 501 }, (_, index) => makeOverview({ id: `r${index}` })));
    expect(isOff(/shopping/)).toBe(true);
    expect(screen.getByText("For at most 500 recipes")).toBeTruthy();
  });

  it("changes who can see one's own recipes, and back to what each was", async () => {
    const before = [{ visibility: "private", recipeIds: ["soup"] }];
    mocks.api.changeRecipeVisibility.mockResolvedValue({ before });
    await openMenu([soup, stew, shakshuka]);
    await userEvent.click(row(/Visibility/));
    const sheet = await screen.findByRole("dialog", { name: "Who can see it" });
    expect(within(sheet).getByText("For your 2 own recipes")).toBeTruthy();
    expect(within(sheet).getAllByRole("option").some((option) => option.getAttribute("aria-selected") === "true")).toBe(false);
    await userEvent.click(within(sheet).getByRole("option", { name: /Public/ }));
    await waitFor(() => expect(mocks.undoToast).toHaveBeenCalledWith("Visibility of 2 recipes changed", expect.any(Function)));
    expect(mocks.api.changeRecipeVisibility).toHaveBeenCalledWith([{ visibility: "public", recipeIds: ["soup", "stew"] }]);
    mocks.undoToast.mock.calls[0]![1]();
    expect(mocks.api.changeRecipeVisibility).toHaveBeenLastCalledWith(before);
  });

  it("exports one recipe like its own page does, and several as a list", async () => {
    const saved = async () => ({ name: mocks.saveBlob.mock.lastCall![1], json: JSON.parse(await (mocks.saveBlob.mock.lastCall![0] as Blob).text()) });
    mocks.api.readRecipes.mockResolvedValueOnce([makeRecipe({ id: "soup", title: "Tomato soup", categoryIds: ["c1"] })]);
    await openMenu([soup]);
    await userEvent.click(row(/Export/));
    await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith("1 recipe exported"));
    expect(await saved()).toMatchObject({ name: "Tomato-soup.json", json: { title: "Tomato soup", categories: [{ name: "Dinner" }] } });

    mocks.api.readRecipes.mockResolvedValueOnce([makeRecipe({ title: "Soup" }), makeRecipe({ title: "Stew" })]);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await userEvent.click(screen.getByRole("button", { name: "More" }));
    await userEvent.click(await screen.findByRole("option", { name: /Export/ }));
    await waitFor(() => expect(mocks.saveBlob).toHaveBeenCalledTimes(2));
    expect(await saved()).toMatchObject({ name: "recipes.json", json: [{ title: "Soup" }, { title: "Stew" }] });
  });

  it("asks before it deletes, leaves the household's recipes alone and offers no undo", async () => {
    mocks.api.deleteRecipes.mockResolvedValue({ deleted: 2, unsaved: 1 });
    await openMenu([soup, stew, shakshuka, curry]);
    await userEvent.click(row(/Delete/));
    const dialog = await screen.findByRole("alertdialog", { name: "Delete 2 recipes?" });
    expect(within(dialog).getByText(/Shakshuka.*Mia.*Curry.*stays/)).toBeTruthy();
    expect(mocks.api.deleteRecipes).not.toHaveBeenCalled();
    await userEvent.click(within(dialog).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith("2 recipes deleted"));
    expect(mocks.api.deleteRecipes).toHaveBeenCalledWith(["soup", "stew", "shakshuka"]);
    expect(mocks.undoToast).not.toHaveBeenCalled();
    expect(end).toHaveBeenCalledTimes(1);
  });
});
