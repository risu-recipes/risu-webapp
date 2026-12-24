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
import { CollectionPage } from "./collectionPage";

const mocks = vi.hoisted(() => ({
  user: null as Partial<PublicUser> | null,
  getCollection: vi.fn(),
  listCollections: vi.fn(),
  updateCollection: vi.fn(),
  deleteCollection: vi.fn(),
  saveCollection: vi.fn(),
  unsaveCollection: vi.fn(),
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
  deleteCollection: mocks.deleteCollection,
  saveCollection: mocks.saveCollection,
  unsaveCollection: mocks.unsaveCollection,
}));
vi.mock("@/api/recipeBatch", async (original) => ({ ...(await original<object>()), changeRecipeCollections: mocks.changeRecipeCollections }));
vi.mock("@/contexts/shoppingListContext", () => ({ useShoppingList: () => ({ addRecipes: mocks.addRecipes, takeBackRecipes: vi.fn() }) }));
vi.mock("@/utils/undoToast", () => ({ undoToast: mocks.undoToast }));
vi.mock("@/hooks/useLibrary", () => ({ useLibrary: () => ({ recipes: mocks.library, stubs: [], isLoading: false, isError: false, retry: vi.fn() }) }));

const soup = makeOverview({ id: "r1", title: "Soup" });
const stew = makeOverview({ id: "r2", title: "Stew", owner: { id: "u2", username: "leo", displayName: "Leo" }, community: { average: 4.8, count: 31, mine: null } });
const mine = makeCollection({ id: "c1", recipes: [soup, stew], unavailableRecipeIds: ["gone"], description: "Fast and filling" });

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={["/collections/c1"]}>
      <Routes>
        <Route path="/collections/:id" element={<CollectionPage />} />
        <Route path="/collections/:id/edit" element={<p>edit mode</p>} />
        <Route path="/" element={<p>start</p>} />
      </Routes>
    </MemoryRouter>
  );

/** Opens the ⋯ and picks a row */
const choose = async (name: string) => {
  await userEvent.click(await screen.findByRole("button", { name: "Collection options" }));
  await userEvent.click(await screen.findByRole("option", { name }));
};

describe("collection page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.user = { id: "u1" };
    mocks.getCollection.mockResolvedValue(mine);
    mocks.listCollections.mockResolvedValue([]);
    mocks.library = [soup, stew, makeOverview({ id: "r3", title: "Pancakes" }), makeOverview({ id: "r4", title: "Waffles" })];
    for (const fn of [mocks.updateCollection, mocks.deleteCollection, mocks.saveCollection, mocks.unsaveCollection]) {
      fn.mockResolvedValue(undefined);
    }
  });

  it("shows placeholders while the collection loads", () => {
    mocks.getCollection.mockReturnValue(new Promise(() => {}));
    renderPage();
    expect(screen.getByRole("status", { name: "Loading" })).toBeTruthy();
  });

  it("shows the owner their collection to read: what it is on one line, and rows without handles and menus", async () => {
    renderPage();
    expect(await screen.findByRole("heading", { level: 1, name: "Weeknight dinners" })).toBeTruthy();
    expect(screen.getByText("Fast and filling")).toBeTruthy();
    const facts = screen.getByText("2 recipes").closest(".collection-facts")!;
    expect([...facts.children].map((part) => part.textContent)).toEqual(["2 recipes", "Private", "by you"]);
    expect(screen.getByRole("link", { name: /Stew.*by Leo/ }).getAttribute("href")).toBe("/recipe/r2");
    expect(screen.queryByRole("button", { name: /Drag to reorder|Options for|from the collection/ })).toBeNull();
    expect(screen.queryByRole("radio")).toBeNull();
  });

  it("opens the edit mode with the pencil", async () => {
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Edit collection" }));
    expect(await screen.findByText("edit mode")).toBeTruthy();
  });

  it("says when saved recipes are no longer available, and takes them out", async () => {
    renderPage();
    expect(await screen.findByText(/1 saved recipe is no longer available/)).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Remove it" }));
    expect(mocks.updateCollection).toHaveBeenCalledWith("c1", { recipes: { remove: ["gone"] } });
  });

  it("says that a private recipe shows only to its owner, in a collection others can see", async () => {
    const secret = makeOverview({ id: "r7", title: "Secret sauce", visibility: "private" });
    mocks.getCollection.mockResolvedValue({ ...mine, recipes: [secret], visibility: "public" });
    const { unmount } = renderPage();
    expect((await screen.findByRole("link", { name: /Secret sauce/ })).textContent).toContain("only you see it here");
    unmount();
    mocks.getCollection.mockResolvedValue({ ...mine, recipes: [secret] });
    renderPage();
    expect((await screen.findByRole("link", { name: /Secret sauce/ })).textContent).not.toContain("only you see it here");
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
    await waitFor(() => expect(mocks.updateCollection).toHaveBeenCalledWith("c1", { recipes: { add: ["r4", "r3"] } }));
    await waitFor(() => expect(mocks.toast.success).toHaveBeenCalledWith("2 recipes added"));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("searches the library in the add sheet, and keeps it open when adding fails", async () => {
    mocks.updateCollection.mockRejectedValue(new Error("nope"));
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
    await screen.findByText("by Leo");
    expect(screen.queryByRole("button", { name: "Add recipes" })).toBeNull();
  });

  it("shows a household collection of a member read-only, without save and report", async () => {
    mocks.getCollection.mockResolvedValue(makeCollection({ id: "c1", owner: { id: "u2", username: "leo", displayName: "Leo" }, visibility: "household", recipes: [soup] }));
    renderPage();
    expect(await screen.findByText("by Leo")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Collection options" }));
    expect(await screen.findByRole("option", { name: "Select recipes" })).toBeTruthy();
    expect(screen.queryByRole("option", { name: "Report" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Edit collection" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Add recipes" })).toBeNull();
  });

  it("opens its options in a sheet named after the collection", async () => {
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Collection options" }));
    const sheet = await screen.findByRole("dialog", { name: "Weeknight dinners" });
    expect(within(sheet).getByRole("option", { name: "Select recipes" })).toBeTruthy();
    expect(within(sheet).queryByRole("option", { name: "Report" })).toBeNull();
    expect(within(sheet).getByRole("option", { name: "Delete collection" })).toBeTruthy();
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("shows the collection's own picture in place of the recipe pictures", async () => {
    mocks.getCollection.mockResolvedValue({ ...mine, hasCover: true, imageVersion: 7 });
    renderPage();
    const picture = await screen.findByRole("img", { name: mine.name });
    expect(picture.getAttribute("src")).toBe("/api/v1/images/collections/c1/cover?v=7");
  });

  it("deletes it after confirming and goes back to the list", async () => {
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Collection options" }));
    await userEvent.click(await screen.findByRole("option", { name: "Delete collection" }));
    await userEvent.click(await screen.findByRole("button", { name: "Delete" }));
    await waitFor(() => expect(mocks.deleteCollection).toHaveBeenCalledWith("c1"));
    expect(await screen.findByText("start")).toBeTruthy();
  });

  it("shows someone else's collection read-only, and saves it with a button", async () => {
    mocks.getCollection.mockResolvedValue(makeCollection({ id: "c1", owner: { id: "u2", username: "leo", displayName: "Leo" }, visibility: "public", recipes: [soup] }));
    renderPage();
    expect(await screen.findByText("by Leo")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Edit collection" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(mocks.saveCollection).toHaveBeenCalledWith("c1");
    // The button goes, so the focus moves to the menu that has "Remove from saved"
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Collection options" })));
  });

  it("says that it is saved instead of the button, and removes it in the menu, with a way back", async () => {
    mocks.getCollection.mockResolvedValue(makeCollection({ id: "c1", owner: { id: "u2", username: "leo", displayName: "Leo" }, visibility: "public", recipes: [soup], saved: true }));
    renderPage();
    expect(await screen.findByText("Saved")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Saved?$/ })).toBeNull();
    await choose("Remove from saved");
    await waitFor(() => expect(mocks.unsaveCollection).toHaveBeenCalledWith("c1"));
    await waitFor(() => expect(mocks.undoToast).toHaveBeenCalledWith("Removed from your saved collections", expect.any(Function)));
    mocks.undoToast.mock.calls[0]![1]();
    await waitFor(() => expect(mocks.saveCollection).toHaveBeenCalledWith("c1"));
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
    await choose("Report");
    await userEvent.click(screen.getByRole("radio", { name: "Copyright" }));
    await userEvent.click(screen.getByRole("button", { name: "Send report" }));
    await waitFor(() => expect(mocks.createReport).toHaveBeenCalledWith({ targetType: "collection", targetId: "c1", reason: "copyright", note: undefined }));
  });

  it("offers no report on a collection that is not public", async () => {
    mocks.getCollection.mockResolvedValue(makeCollection({ id: "c1", owner: { id: "u2", username: "leo", displayName: "Leo" }, visibility: "private", recipes: [soup] }));
    renderPage();
    await screen.findByText("by Leo");
    await userEvent.click(screen.getByRole("button", { name: "Collection options" }));
    expect(await screen.findByRole("option", { name: "Select recipes" })).toBeTruthy();
    expect(screen.queryByRole("option", { name: "Report" })).toBeNull();
  });

  it("lets a visitor read a public collection without a save button", async () => {
    mocks.user = null;
    mocks.getCollection.mockResolvedValue(makeCollection({ id: "c1", owner: { id: "u2", username: "leo", displayName: "Leo" }, visibility: "public", recipes: [soup] }));
    renderPage();
    expect(await screen.findByText("by Leo")).toBeTruthy();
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

  it("selects recipes without the buttons for everything else, and takes them out with undo", async () => {
    const removed = [{ id: "c1", recipeIds: ["r2"], positions: [1] }];
    mocks.changeRecipeCollections.mockResolvedValue({ added: [], removed, created: [] });
    renderPage();
    await choose("Select recipes");
    expect(screen.queryByRole("button", { name: /Edit collection|Collection options/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Add recipes" })).toBeNull();
    expect(screen.queryByText(/no longer available/)).toBeNull();
    expect(screen.queryByRole("link", { name: /Stew/ })).toBeNull();
    expect(screen.getByRole("button", { name: "Remove" }).hasAttribute("disabled")).toBe(true);
    await userEvent.click(screen.getByRole("checkbox", { name: "Stew" }));
    const loads = mocks.getCollection.mock.calls.length;
    await userEvent.click(screen.getByRole("button", { name: "Remove" }));
    await waitFor(() => expect(mocks.undoToast).toHaveBeenCalledWith("1 recipe removed from the collection", expect.any(Function)));
    expect(mocks.changeRecipeCollections).toHaveBeenCalledWith({ remove: [{ id: "c1", recipeIds: ["r2"] }] });
    expect(mocks.getCollection.mock.calls.length).toBeGreaterThan(loads);
    expect(await screen.findByRole("button", { name: "Collection options" })).toBeTruthy();
    mocks.undoToast.mock.calls[0]![1]();
    await waitFor(() => expect(mocks.changeRecipeCollections).toHaveBeenLastCalledWith({ add: removed, remove: [] }));
  });

  it("lets a member put someone else's recipes on the shopping list, but not take them out", async () => {
    mocks.addRecipes.mockResolvedValue({ groupIds: ["g"], itemIds: [] });
    mocks.getCollection.mockResolvedValue({ ...mine, owner: { id: "u2", username: "leo", displayName: "Leo" }, visibility: "public" });
    renderPage();
    await choose("Select recipes");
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
    await screen.findAllByText("by Leo");
    expect(screen.queryByRole("button", { name: "Collection options" })).toBeNull();
  });
});
