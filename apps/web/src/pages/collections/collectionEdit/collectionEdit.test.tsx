import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "@/api/client";
import { makeCollection } from "@/test/collectionFixtures";
import { makeOverview } from "@/test/recipeFixtures";
import { renderWithProviders } from "@/test/renderWithProviders";
import { dragWithKeyboard, stubSortableLayout } from "@/test/sortableLayout";
import { CollectionEdit } from "./collectionEdit";

const mocks = vi.hoisted(() => ({
  user: null as { id: string } | null,
  getCollection: vi.fn(),
  updateCollection: vi.fn(),
  putCollectionCover: vi.fn(),
  deleteCollectionCover: vi.fn(),
  putCollectionCoverPosition: vi.fn(),
  compressRecipePhoto: vi.fn(),
  library: [] as unknown[],
  toast: Object.assign(vi.fn(), { success: vi.fn(), danger: vi.fn() }),
}));

vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<object>()), toast: mocks.toast }));
vi.mock("@/contexts/authContext", () => ({ useAuth: () => ({ user: mocks.user }) }));
vi.mock("@/hooks/useCategories", () => ({ useCategories: () => [] }));
vi.mock("@/api/collections", () => ({
  getCollection: mocks.getCollection,
  updateCollection: mocks.updateCollection,
  putCollectionCover: mocks.putCollectionCover,
  deleteCollectionCover: mocks.deleteCollectionCover,
  putCollectionCoverPosition: mocks.putCollectionCoverPosition,
}));
vi.mock("@/utils/photos/compressImage", () => ({ compressRecipePhoto: mocks.compressRecipePhoto }));
vi.mock("@/hooks/useLibrary", () => ({ useLibrary: () => ({ recipes: mocks.library, stubs: [], isLoading: false, isError: false, retry: vi.fn() }) }));

const soup = makeOverview({ id: "r1", title: "Soup" });
const stew = makeOverview({ id: "r2", title: "Stew" });
const waffles = makeOverview({ id: "r4", title: "Waffles" });
const mine = makeCollection({ id: "c1", recipes: [soup, stew], unavailableRecipeIds: ["gone"], description: "Fast and filling" });

const renderPage = () => renderWithProviders(<CollectionEdit />, { route: "/collections/c1/edit", path: "/collections/:id/edit", otherRoutes: { "/collections/:id": "reading page" } });
const save = async () => userEvent.click(screen.getByRole("button", { name: "Save" }));

describe("collection edit mode", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.user = { id: "u1" };
    mocks.library = [soup, stew, waffles];
    mocks.getCollection.mockResolvedValue(mine);
    mocks.updateCollection.mockResolvedValue(mine);
    URL.createObjectURL = vi.fn(() => "blob:preview");
    URL.revokeObjectURL = vi.fn();
  });

  it("saves every change at once and goes back to the collection", async () => {
    const { router } = renderPage();
    const name = await screen.findByLabelText("Name");
    await userEvent.clear(name);
    await userEvent.type(name, "Dinners");
    await userEvent.click(screen.getByRole("radio", { name: "Public" }));
    expect(screen.getByText(/Shown on your profile and in Discover/)).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Remove Stew from the collection" }));
    await userEvent.click(screen.getByRole("button", { name: "Remove the entry that is no longer available" }));
    await userEvent.click(screen.getByRole("button", { name: "Add recipes" }));
    const dialog = await screen.findByRole("dialog");
    // Taken out in the draft, so it can be put back
    expect(within(dialog).getByRole("checkbox", { name: /Stew/ }).hasAttribute("disabled")).toBe(false);
    await userEvent.click(within(dialog).getByRole("checkbox", { name: /Waffles/ }));
    await userEvent.click(within(dialog).getByRole("button", { name: "Add 1 recipe" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getAllByRole("listitem").map((row) => within(row).getByText(/Soup|Waffles/).textContent)).toEqual(["Soup", "Waffles"]);
    expect(mocks.updateCollection).not.toHaveBeenCalled();
    await save();
    expect(await screen.findByText("reading page")).toBeTruthy();
    expect(router.state.location.pathname).toBe("/collections/c1");
    expect(mocks.updateCollection.mock.calls).toEqual([["c1", { name: "Dinners", visibility: "public", recipes: { add: ["r4"], remove: ["r2", "gone"] } }]]);
  });

  it("moves a recipe by its handle and sends the order with Save", async () => {
    const restore = stubSortableLayout();
    try {
      renderPage();
      await dragWithKeyboard(await screen.findByRole("button", { name: "Drag to reorder Soup" }), 1);
      await waitFor(() => expect(screen.getAllByRole("button", { name: /Drag to reorder/ }).map((handle) => handle.getAttribute("aria-label"))).toEqual(["Drag to reorder Stew", "Drag to reorder Soup"]));
      await save();
      await waitFor(() => expect(mocks.updateCollection).toHaveBeenCalledWith("c1", { recipes: { order: ["r2", "r1"] } }));
    } finally {
      restore();
    }
  });

  it("gives the focus to the next row's button after one was removed", async () => {
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Remove Soup from the collection" }));
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Remove Stew from the collection");
  });

  it("does not open recipes, which would lose the changes", async () => {
    renderPage();
    expect(await screen.findByText("Stew")).toBeTruthy();
    expect(screen.queryByRole("link", { name: /Stew/ })).toBeNull();
  });

  it("ends with the footer of the app, like the page it belongs to", async () => {
    renderPage();
    expect(await screen.findByTestId("page-footer")).toBeTruthy();
  });

  it("leaves at once without a change, sending nothing", async () => {
    renderPage();
    await screen.findByLabelText("Name");
    await save();
    expect(await screen.findByText("reading page")).toBeTruthy();
    expect(mocks.updateCollection).not.toHaveBeenCalled();
  });

  it("asks before leaving with changes", async () => {
    renderPage();
    await userEvent.type(await screen.findByLabelText("Description"), "!");
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    const ask = await screen.findByRole("alertdialog", { name: "Discard your changes?" });
    expect(ask.textContent).toContain("changes you made to this collection");
    await userEvent.click(within(ask).getByRole("button", { name: "Keep editing" }));
    expect(screen.getByLabelText<HTMLTextAreaElement>("Description").value).toBe("Fast and filling!");
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await userEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Discard" }));
    expect(await screen.findByText("reading page")).toBeTruthy();
    expect(mocks.updateCollection).not.toHaveBeenCalled();
  });

  it("stays with the changes when saving fails", async () => {
    mocks.updateCollection.mockRejectedValue(new ApiRequestError(404, "recipes_gone", "x"));
    renderPage();
    await userEvent.type(await screen.findByLabelText("Name"), "!");
    await save();
    await waitFor(() => expect(mocks.toast.danger).toHaveBeenCalledWith("One of these recipes is gone. Nothing was changed."));
    expect(screen.getByLabelText<HTMLInputElement>("Name").value).toBe("Weeknight dinners!");
  });

  it("does not leave while saving, and goes back only once", async () => {
    let finish = (_: typeof mine) => {};
    mocks.updateCollection.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const { router } = renderPage();
    await userEvent.type(await screen.findByLabelText("Name"), "!");
    await save();
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    // The browser's back button still works, after asking
    void act(() => void router.navigate("/collections/c1"));
    await userEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Discard" }));
    expect(await screen.findByText("reading page")).toBeTruthy();
    const { key } = router.state.location;
    await act(async () => finish({ ...mine, name: "Weeknight dinners!" }));
    expect(router.state.location.key).toBe(key);
  });

  it("wants a name", async () => {
    renderPage();
    await userEvent.clear(await screen.findByLabelText("Name"));
    await save();
    expect(mocks.updateCollection).not.toHaveBeenCalled();
    expect(screen.queryByText("reading page")).toBeNull();
  });

  it("uploads a picked picture with Save, and only that again when just the upload failed", async () => {
    const photo = new Blob(["picked"], { type: "image/webp" });
    mocks.compressRecipePhoto.mockResolvedValue(photo);
    mocks.putCollectionCover.mockRejectedValueOnce(new Error("Offline"));
    // Somebody added a recipe meanwhile: the second try must not take it out again
    mocks.updateCollection.mockResolvedValue({ ...mine, name: "Weeknight dinners!", recipes: [soup, stew, waffles] });
    const { container } = renderPage();
    await userEvent.type(await screen.findByLabelText("Name"), "!");
    await userEvent.upload(container.querySelector("input[type=file]") as HTMLInputElement, new File(["x"], "cover.jpg", { type: "image/jpeg" }));
    await waitFor(() => expect(screen.getByRole("img", { name: mine.name }).getAttribute("src")).toBe("blob:preview"));
    expect(mocks.putCollectionCover).not.toHaveBeenCalled();
    await save();
    await waitFor(() => expect(mocks.toast.danger).toHaveBeenCalledWith("Offline"));
    await save();
    expect(await screen.findByText("reading page")).toBeTruthy();
    expect(mocks.updateCollection).toHaveBeenCalledTimes(1);
    expect(mocks.putCollectionCover.mock.calls).toEqual([["c1", photo], ["c1", photo]]);
  });

  it("goes back to the recipes' pictures when its own is removed", async () => {
    mocks.getCollection.mockResolvedValue({ ...mine, hasCover: true, imageVersion: 7 });
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Change picture" }));
    await userEvent.click(await screen.findByRole("option", { name: "Remove picture" }));
    await waitFor(() => expect(screen.queryByRole("img", { name: mine.name })).toBeNull());
    await save();
    await waitFor(() => expect(mocks.deleteCollectionCover).toHaveBeenCalledWith("c1"));
    expect(mocks.updateCollection).not.toHaveBeenCalled();
  });

  it("saves which part of its own picture shows, without sending the picture again", async () => {
    mocks.getCollection.mockResolvedValue({ ...mine, hasCover: true, imageVersion: 7 });
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Adjust picture" }));
    await userEvent.keyboard("{ArrowUp}");
    // Also while it is still being adjusted
    await save();
    await waitFor(() => expect(mocks.putCollectionCoverPosition).toHaveBeenCalledWith("c1", { x: 50, y: 55 }));
    expect(mocks.putCollectionCover).not.toHaveBeenCalled();
    expect(mocks.updateCollection).not.toHaveBeenCalled();
    expect(await screen.findByText("reading page")).toBeTruthy();
  });

  it("has nothing to adjust while it shows the pictures of its recipes", async () => {
    renderPage();
    await screen.findByRole("button", { name: "Change picture" });
    expect(screen.queryByRole("button", { name: "Adjust picture" })).toBeNull();
  });

  it("is only for the owner: anyone else sees the collection", async () => {
    mocks.user = { id: "u2" };
    renderPage();
    expect(await screen.findByText("reading page")).toBeTruthy();
  });
});
