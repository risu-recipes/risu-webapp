import type { PublicUser } from "@risu/shared/user";
import { deletedUserId } from "@risu/shared/user";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "@/api/client";
import { i18n } from "@/i18n/i18n";
import { makeCollection } from "@/test/collectionFixtures";
import { makeOverview } from "@/test/recipeFixtures";
import { dragWithKeyboard, stubSortableLayout } from "@/test/sortableLayout";
import { CollectionPage } from "./collectionPage";

const mocks = vi.hoisted(() => ({
  user: null as Partial<PublicUser> | null,
  getCollection: vi.fn(),
  listCollections: vi.fn(),
  updateCollection: vi.fn(),
  deleteCollection: vi.fn(),
  removeCollectionRecipe: vi.fn(),
  reorderCollection: vi.fn(),
  saveCollection: vi.fn(),
  unsaveCollection: vi.fn(),
  addCollectionRecipe: vi.fn(),
  putCollectionCover: vi.fn(),
  deleteCollectionCover: vi.fn(),
  compressRecipePhoto: vi.fn(),
  library: [] as unknown[],
  createReport: vi.fn(),
  changeRecipeCollections: vi.fn(),
  addRecipes: vi.fn(),
  undoToast: vi.fn(),
  toast: Object.assign(vi.fn(), { success: vi.fn(), danger: vi.fn() }),
}));

vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<object>()), toast: mocks.toast }));

vi.mock("@/contexts/authContext", () => ({ useAuth: () => ({ user: mocks.user }) }));
vi.mock("@/hooks/useCategories", () => ({ useCategories: () => [] }));
vi.mock("@/api/reports", () => ({ createReport: mocks.createReport }));
vi.mock("@/api/collections", () => ({
  getCollection: mocks.getCollection,
  listCollections: mocks.listCollections,
  updateCollection: mocks.updateCollection,
  setCollectionVisibility: (id: string, visibility: string) => mocks.updateCollection(id, { visibility }),
  deleteCollection: mocks.deleteCollection,
  removeCollectionRecipe: mocks.removeCollectionRecipe,
  reorderCollection: mocks.reorderCollection,
  saveCollection: mocks.saveCollection,
  unsaveCollection: mocks.unsaveCollection,
  addCollectionRecipe: mocks.addCollectionRecipe,
  putCollectionCover: mocks.putCollectionCover,
  deleteCollectionCover: mocks.deleteCollectionCover,
}));
vi.mock("@/api/recipeBatch", async (original) => ({ ...(await original<object>()), changeRecipeCollections: mocks.changeRecipeCollections }));
vi.mock("@/contexts/shoppingListContext", () => ({ useShoppingList: () => ({ addRecipes: mocks.addRecipes, takeBackRecipes: vi.fn() }) }));
vi.mock("@/utils/undoToast", () => ({ undoToast: mocks.undoToast }));
vi.mock("@/utils/photos/compressImage", () => ({ compressRecipePhoto: mocks.compressRecipePhoto }));
vi.mock("@/hooks/useLibrary", () => ({ useLibrary: () => ({ recipes: mocks.library, stubs: [], isLoading: false, isError: false, retry: vi.fn() }) }));

const soup = makeOverview({ id: "r1", title: "Soup" });
const stew = makeOverview({ id: "r2", title: "Stew", owner: { id: "u2", username: "leo", displayName: "Leo" }, community: { average: 4.8, count: 31, mine: null } });
const mine = makeCollection({ id: "c1", recipes: [soup, stew], unavailableRecipeIds: ["gone"], description: "Fast and filling" });

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={["/collections/c1"]}>
      <Routes>
        <Route path="/collections/:id" element={<CollectionPage />} />
        <Route path="/" element={<p>start</p>} />
      </Routes>
    </MemoryRouter>
  );

describe("collection page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.user = { id: "u1" };
    mocks.getCollection.mockResolvedValue(mine);
    mocks.listCollections.mockResolvedValue([]);
    mocks.library = [soup, stew, makeOverview({ id: "r3", title: "Pancakes" }), makeOverview({ id: "r4", title: "Waffles" })];
    URL.createObjectURL = vi.fn(() => "blob:preview");
    URL.revokeObjectURL = vi.fn();
    for (const fn of [mocks.putCollectionCover, mocks.deleteCollectionCover, mocks.addCollectionRecipe, mocks.updateCollection, mocks.deleteCollection, mocks.removeCollectionRecipe, mocks.reorderCollection, mocks.saveCollection, mocks.unsaveCollection]) {
      fn.mockResolvedValue(undefined);
    }
  });

  it("shows a placeholder header and recipes while the collection loads", () => {
    mocks.getCollection.mockReturnValue(new Promise(() => {}));
    renderPage();
    expect(screen.getByRole("status", { name: "Loading" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Collection" })).toBeTruthy();
  });

  it("shows the owner their collection with recipes, description and who sees it", async () => {
    renderPage();
    expect(await screen.findByRole("heading", { name: "Weeknight dinners" })).toBeTruthy();
    expect(screen.getByText("Fast and filling")).toBeTruthy();
    expect(screen.getByText("Collection by you")).toBeTruthy();
    expect(screen.getByText("2 recipes")).toBeTruthy();
    expect(screen.getByText("by Leo")).toBeTruthy();
    expect(screen.getByText("No longer available")).toBeTruthy();
    expect(screen.getByRole("radio", { name: "Private" }).getAttribute("aria-checked")).toBe("true");
    expect(screen.getByText("Only you can see it.")).toBeTruthy();
  });

  it("makes it public, or shares it with the household", async () => {
    renderPage();
    await userEvent.click(await screen.findByRole("radio", { name: "Public" }));
    expect(mocks.updateCollection).toHaveBeenCalledWith("c1", { visibility: "public" });
    await userEvent.click(await screen.findByRole("radio", { name: "Household" }));
    expect(mocks.updateCollection).toHaveBeenCalledWith("c1", { visibility: "household" });
  });

  it("adds several recipes of the library at once, in the order they were ticked, and not the ones already in", async () => {
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Add recipes" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getAllByText("Already in this collection")).toHaveLength(2);
    expect(within(dialog).getByRole("button", { name: "Add 0 recipes" }).hasAttribute("disabled")).toBe(true);
    await userEvent.click(within(dialog).getByRole("checkbox", { name: /Waffles/ }));
    await userEvent.click(within(dialog).getByRole("checkbox", { name: /Pancakes/ }));
    // Recipes the collection holds are ticked and cannot be changed
    expect(within(dialog).getByRole("checkbox", { name: /Soup/ }).hasAttribute("disabled")).toBe(true);
    await userEvent.click(within(dialog).getByRole("button", { name: "Add 2 recipes" }));
    await waitFor(() => expect(mocks.addCollectionRecipe).toHaveBeenCalledTimes(2));
    expect(mocks.addCollectionRecipe.mock.calls).toEqual([["c1", "r4"], ["c1", "r3"]]);
    await waitFor(() => expect(mocks.toast.success).toHaveBeenCalledWith("2 recipes added"));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("searches the library in the add sheet, and keeps it open when adding fails", async () => {
    mocks.addCollectionRecipe.mockRejectedValue(new Error("nope"));
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Add recipes" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.type(within(dialog).getByRole("searchbox", { name: "Search your recipes" }), "pan");
    expect(within(dialog).queryByRole("checkbox", { name: /Waffles/ })).toBeNull();
    await userEvent.click(within(dialog).getByRole("checkbox", { name: /Pancakes/ }));
    await userEvent.click(within(dialog).getByRole("button", { name: "Add 1 recipe" }));
    await waitFor(() => expect(mocks.toast.danger).toHaveBeenCalled());
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("offers no add button on someone else's collection", async () => {
    mocks.getCollection.mockResolvedValue(makeCollection({ id: "c1", owner: { id: "u2", username: "leo", displayName: "Leo" }, visibility: "public", recipes: [soup] }));
    renderPage();
    await screen.findByText("Collection by Leo");
    expect(screen.queryByRole("button", { name: "Add recipes" })).toBeNull();
  });

  it("shows a household collection of a member read-only, without save and report", async () => {
    mocks.getCollection.mockResolvedValue(makeCollection({ id: "c1", owner: { id: "u2", username: "leo", displayName: "Leo" }, visibility: "household", recipes: [soup] }));
    renderPage();
    expect(await screen.findByText("Collection by Leo")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Report" })).toBeNull();
    expect(screen.queryByRole("radio", { name: "Household" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Add recipes" })).toBeNull();
  });

  it("moves a recipe down, sending every entry including the ones the owner cannot open", async () => {
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Options for Soup" }));
    await userEvent.click(await screen.findByRole("option", { name: "Move down" }));
    expect(mocks.reorderCollection).toHaveBeenCalledWith("c1", ["r2", "r1", "gone"]);
  });

  it("moves a recipe dragged by its handle, in one call", async () => {
    const restore = stubSortableLayout();
    try {
      renderPage();
      await dragWithKeyboard(await screen.findByRole("button", { name: "Drag to reorder Soup" }), 1);
      await waitFor(() => expect(mocks.reorderCollection).toHaveBeenCalledWith("c1", ["r2", "r1", "gone"]));
      expect(mocks.reorderCollection).toHaveBeenCalledTimes(1);
    } finally {
      restore();
    }
  });

  it("says the collection changed elsewhere when a move is refused, and loads it again", async () => {
    mocks.reorderCollection.mockRejectedValue(new ApiRequestError(400, undefined, "Bad request"));
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Options for Soup" }));
    const loads = mocks.getCollection.mock.calls.length;
    await userEvent.click(await screen.findByRole("option", { name: "Move down" }));
    await waitFor(() => expect(mocks.toast.danger).toHaveBeenCalledWith("The collection changed somewhere else. It is up to date now, try again."));
    await waitFor(() => expect(mocks.getCollection.mock.calls.length).toBeGreaterThan(loads));
  });

  it("removes a recipe, and an entry that is no longer available", async () => {
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Options for Stew" }));
    await userEvent.click(await screen.findByRole("option", { name: "Remove from collection" }));
    expect(mocks.removeCollectionRecipe).toHaveBeenCalledWith("c1", "r2");
    await userEvent.click(screen.getAllByRole("button", { name: "Remove from collection" }).at(-1)!);
    expect(mocks.removeCollectionRecipe).toHaveBeenCalledWith("c1", "gone");
  });

  it("opens its options in a sheet named after the collection", async () => {
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Collection options" }));
    const sheet = await screen.findByRole("dialog", { name: "Weeknight dinners" });
    expect(within(sheet).getByRole("option", { name: "Edit details" })).toBeTruthy();
    expect(within(sheet).getByRole("option", { name: "Delete collection" })).toBeTruthy();
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("renames it from the edit sheet", async () => {
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Collection options" }));
    await userEvent.click(await screen.findByRole("option", { name: "Edit details" }));
    const name = await screen.findByLabelText("Name");
    await userEvent.clear(name);
    await userEvent.type(name, "Dinners");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mocks.updateCollection).toHaveBeenCalledWith("c1", { name: "Dinners", description: "Fast and filling" }));
  });

  it("shows the collection's own picture in place of the recipe pictures", async () => {
    mocks.getCollection.mockResolvedValue({ ...mine, hasCover: true, imageVersion: 7 });
    renderPage();
    const picture = await screen.findByRole("img", { name: mine.name });
    expect(picture.getAttribute("src")).toBe("/api/v1/images/collections/c1/cover?v=7");
  });

  it("sets its own picture from the edit sheet, saved with the details", async () => {
    const photo = new Blob(["picked"], { type: "image/webp" });
    mocks.compressRecipePhoto.mockResolvedValue(photo);
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Collection options" }));
    await userEvent.click(await screen.findByRole("option", { name: "Edit details" }));
    const sheet = await screen.findByRole("dialog");
    expect(within(sheet).getByText("Shows the first recipe's picture until you choose one of your own.")).toBeTruthy();
    expect(within(sheet).queryByRole("button", { name: "Remove picture" })).toBeNull();
    await userEvent.upload(sheet.querySelector("input[type=file]") as HTMLInputElement, new File(["x"], "cover.jpg", { type: "image/jpeg" }));
    expect(await within(sheet).findByRole("button", { name: "Remove picture" })).toBeTruthy();
    expect(within(sheet).getByRole("img", { name: mine.name }).getAttribute("src")).toBe("blob:preview");
    expect(mocks.putCollectionCover).not.toHaveBeenCalled();
    await userEvent.click(within(sheet).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mocks.putCollectionCover).toHaveBeenCalledWith("c1", photo));
    expect(mocks.updateCollection).toHaveBeenCalledWith("c1", { name: mine.name, description: "Fast and filling" });
    expect(mocks.deleteCollectionCover).not.toHaveBeenCalled();
  });

  it("goes back to the automatic picture when its own is removed", async () => {
    mocks.getCollection.mockResolvedValue({ ...mine, hasCover: true, imageVersion: 7 });
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Collection options" }));
    await userEvent.click(await screen.findByRole("option", { name: "Edit details" }));
    const sheet = await screen.findByRole("dialog");
    expect(within(sheet).getByText(/Your own picture/)).toBeTruthy();
    await userEvent.click(within(sheet).getByRole("button", { name: "Remove picture" }));
    await userEvent.click(within(sheet).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mocks.deleteCollectionCover).toHaveBeenCalledWith("c1"));
    expect(mocks.putCollectionCover).not.toHaveBeenCalled();
  });

  it("deletes it after confirming and goes back to the list", async () => {
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Collection options" }));
    await userEvent.click(await screen.findByRole("option", { name: "Delete collection" }));
    await userEvent.click(await screen.findByRole("button", { name: "Delete" }));
    await waitFor(() => expect(mocks.deleteCollection).toHaveBeenCalledWith("c1"));
    expect(await screen.findByText("start")).toBeTruthy();
  });

  it("shows someone else's collection read-only, with save and unsave", async () => {
    mocks.getCollection.mockResolvedValue(makeCollection({ id: "c1", owner: { id: "u2", username: "leo", displayName: "Leo" }, visibility: "public", recipes: [soup] }));
    renderPage();
    expect(await screen.findByText("Collection by Leo")).toBeTruthy();
    expect(screen.queryByRole("radio", { name: "Private" })).toBeNull();
    expect(screen.queryByRole("button", { name: /Drag to reorder/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Collection options" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(mocks.saveCollection).toHaveBeenCalledWith("c1");
  });

  it("names the owner of a recipe whose account is gone in the app language", async () => {
    const orphan = makeOverview({ id: "r9", title: "Old stew", owner: { id: deletedUserId, username: "deleted-user", displayName: "Deleted user" } });
    mocks.getCollection.mockResolvedValue(makeCollection({ id: "c1", owner: { id: "u2", username: "leo", displayName: "Leo" }, visibility: "public", recipes: [orphan] }));
    await i18n.changeLanguage("de");
    try {
      renderPage();
      expect(await screen.findByText("von Gelöschter Nutzer")).toBeTruthy();
    } finally {
      await i18n.changeLanguage("en");
    }
  });

  it("reports someone else's public collection", async () => {
    mocks.createReport.mockResolvedValue({ id: "x", createdAt: "" });
    mocks.getCollection.mockResolvedValue(makeCollection({ id: "c1", owner: { id: "u2", username: "leo", displayName: "Leo" }, visibility: "public", recipes: [soup] }));
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Report" }));
    await userEvent.click(screen.getByRole("radio", { name: "Copyright" }));
    await userEvent.click(screen.getByRole("button", { name: "Send report" }));
    await waitFor(() => expect(mocks.createReport).toHaveBeenCalledWith({ targetType: "collection", targetId: "c1", reason: "copyright", note: undefined }));
  });

  it("offers no report on a private collection or to a visitor", async () => {
    mocks.getCollection.mockResolvedValue(makeCollection({ id: "c1", owner: { id: "u2", username: "leo", displayName: "Leo" }, visibility: "private", recipes: [soup] }));
    renderPage();
    await screen.findByText("Collection by Leo");
    expect(screen.queryByRole("button", { name: "Report" })).toBeNull();
  });

  it("lets a visitor read a public collection without a save button", async () => {
    mocks.user = null;
    mocks.getCollection.mockResolvedValue(makeCollection({ id: "c1", owner: { id: "u2", username: "leo", displayName: "Leo" }, visibility: "public", recipes: [soup] }));
    renderPage();
    expect(await screen.findByText("Collection by Leo")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
  });

  it("offers to remove a saved collection that is private now", async () => {
    mocks.getCollection.mockRejectedValue(new ApiRequestError(404, "not_found", "Not found"));
    mocks.listCollections.mockResolvedValue([{ id: "c1", name: "Summer salads", owner: { id: "u2", username: "leo", displayName: "Leo" }, available: false, savedAt: "" }]);
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Remove from saved" }));
    expect(mocks.unsaveCollection).toHaveBeenCalledWith("c1");
    expect(await screen.findByText("start")).toBeTruthy();
  });

  it("only offers the way back when the collection was never saved", async () => {
    mocks.getCollection.mockRejectedValue(new ApiRequestError(404, "not_found", "Not found"));
    renderPage();
    expect(await screen.findByRole("heading", { name: "This collection is not available" })).toBeTruthy();
    await waitFor(() => expect(screen.getByRole("link", { name: "Back to collections" })).toBeTruthy());
    expect(screen.queryByRole("button", { name: "Remove from saved" })).toBeNull();
  });

  it("selects recipes without handles, menus and unavailable entries, and takes them out with undo", async () => {
    const removed = [{ id: "c1", recipeIds: ["r2"], positions: [1] }];
    mocks.changeRecipeCollections.mockResolvedValue({ added: [], removed, created: [] });
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Select recipes" }));
    expect(screen.queryByRole("button", { name: /Drag to reorder|Options for/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Add recipes" })).toBeNull();
    expect(screen.queryByText("No longer available")).toBeNull();
    expect(screen.queryByRole("link", { name: /Stew/ })).toBeNull();
    expect(screen.getByRole("button", { name: "Remove" }).hasAttribute("disabled")).toBe(true);
    await userEvent.click(screen.getByRole("checkbox", { name: "Stew" }));
    const loads = mocks.getCollection.mock.calls.length;
    await userEvent.click(screen.getByRole("button", { name: "Remove" }));
    await waitFor(() => expect(mocks.undoToast).toHaveBeenCalledWith("1 recipe removed from the collection", expect.any(Function)));
    expect(mocks.changeRecipeCollections).toHaveBeenCalledWith({ remove: [{ id: "c1", recipeIds: ["r2"] }] });
    expect(mocks.getCollection.mock.calls.length).toBeGreaterThan(loads);
    expect(await screen.findByRole("button", { name: "Options for Soup" })).toBeTruthy();
    mocks.undoToast.mock.calls[0]![1]();
    await waitFor(() => expect(mocks.changeRecipeCollections).toHaveBeenLastCalledWith({ add: removed, remove: [] }));
  });

  it("lets a member put someone else's recipes on the shopping list, but not take them out", async () => {
    mocks.addRecipes.mockResolvedValue({ groupIds: ["g"], itemIds: [] });
    mocks.getCollection.mockResolvedValue({ ...mine, owner: { id: "u2", username: "leo", displayName: "Leo" }, visibility: "public" });
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Select recipes" }));
    await userEvent.click(screen.getByRole("button", { name: "Select all" }));
    expect(screen.queryByRole("button", { name: "Remove" })).toBeNull();
    expect(screen.getByRole("button", { name: "Collections" })).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Shopping list" }));
    await waitFor(() => expect(mocks.addRecipes).toHaveBeenCalledWith(["r1", "r2"]));
  });

  it("offers a visitor no selecting", async () => {
    mocks.user = null;
    mocks.getCollection.mockResolvedValue({ ...mine, owner: { id: "u2", username: "leo", displayName: "Leo" }, visibility: "public" });
    renderPage();
    await screen.findByText("Collection by Leo");
    expect(screen.queryByRole("button", { name: "Select recipes" })).toBeNull();
  });
});
