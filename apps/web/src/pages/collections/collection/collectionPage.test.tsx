import type { PublicUser } from "@risu/shared/user";
import { deletedUserId } from "@risu/shared/user";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "../../../api/client";
import { i18n } from "../../../i18n/i18n";
import { makeCollection } from "../../../test/collectionFixtures";
import { makeOverview } from "../../../test/recipeFixtures";
import { dragWithKeyboard, stubSortableLayout } from "../../../test/sortableLayout";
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
  createReport: vi.fn(),
  toast: { success: vi.fn(), danger: vi.fn() },
}));

vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<object>()), toast: mocks.toast }));

vi.mock("../../../contexts/authContext", () => ({ useAuth: () => ({ user: mocks.user }) }));
vi.mock("../../../hooks/useCategories", () => ({ useCategories: () => [] }));
vi.mock("../../../api/reports", () => ({ createReport: mocks.createReport }));
vi.mock("../../../api/collections", () => ({
  getCollection: mocks.getCollection,
  listCollections: mocks.listCollections,
  updateCollection: mocks.updateCollection,
  setCollectionVisibility: (id: string, visibility: string) => mocks.updateCollection(id, { visibility }),
  deleteCollection: mocks.deleteCollection,
  removeCollectionRecipe: mocks.removeCollectionRecipe,
  reorderCollection: mocks.reorderCollection,
  saveCollection: mocks.saveCollection,
  unsaveCollection: mocks.unsaveCollection,
}));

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
    for (const fn of [mocks.updateCollection, mocks.deleteCollection, mocks.removeCollectionRecipe, mocks.reorderCollection, mocks.saveCollection, mocks.unsaveCollection]) {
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
    expect(screen.getByRole("switch", { name: "Public collection" })).toBeTruthy();
  });

  it("makes it public", async () => {
    renderPage();
    await userEvent.click(await screen.findByRole("switch", { name: "Public collection" }));
    expect(mocks.updateCollection).toHaveBeenCalledWith("c1", { visibility: "public" });
  });

  it("moves a recipe down, sending every entry including the ones the owner cannot open", async () => {
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Options for Soup" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Move down" }));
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
    await userEvent.click(await screen.findByRole("menuitem", { name: "Move down" }));
    await waitFor(() => expect(mocks.toast.danger).toHaveBeenCalledWith("The collection changed somewhere else. It is up to date now, try again."));
    await waitFor(() => expect(mocks.getCollection.mock.calls.length).toBeGreaterThan(loads));
  });

  it("removes a recipe, and an entry that is no longer available", async () => {
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Options for Stew" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Remove from collection" }));
    expect(mocks.removeCollectionRecipe).toHaveBeenCalledWith("c1", "r2");
    await userEvent.click(screen.getAllByRole("button", { name: "Remove from collection" }).at(-1)!);
    expect(mocks.removeCollectionRecipe).toHaveBeenCalledWith("c1", "gone");
  });

  it("renames it from the edit sheet", async () => {
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Collection options" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Edit details" }));
    const name = await screen.findByLabelText("Name");
    await userEvent.clear(name);
    await userEvent.type(name, "Dinners");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mocks.updateCollection).toHaveBeenCalledWith("c1", { name: "Dinners", description: "Fast and filling" }));
  });

  it("deletes it after confirming and goes back to the list", async () => {
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Collection options" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Delete collection" }));
    await userEvent.click(await screen.findByRole("button", { name: "Delete" }));
    await waitFor(() => expect(mocks.deleteCollection).toHaveBeenCalledWith("c1"));
    expect(await screen.findByText("start")).toBeTruthy();
  });

  it("shows someone else's collection read-only, with save and unsave", async () => {
    mocks.getCollection.mockResolvedValue(makeCollection({ id: "c1", owner: { id: "u2", username: "leo", displayName: "Leo" }, visibility: "public", recipes: [soup] }));
    renderPage();
    expect(await screen.findByText("Collection by Leo")).toBeTruthy();
    expect(screen.queryByRole("switch")).toBeNull();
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
});
