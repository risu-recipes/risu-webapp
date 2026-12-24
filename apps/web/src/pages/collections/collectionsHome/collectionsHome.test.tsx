import type { PublicUser } from "@risu/shared/user";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "@/api/client";
import { makeCollectionSummary } from "@/test/collectionFixtures";
import { CollectionsHome } from "./collectionsHome";

const mocks = vi.hoisted(() => ({ user: { id: "u1" } as Partial<PublicUser>, listCollections: vi.fn(), createCollection: vi.fn(), changeCollectionsVisibility: vi.fn(), deleteCollections: vi.fn(), undoToast: vi.fn(), toast: vi.fn(), danger: vi.fn() }));

vi.mock("@/contexts/authContext", () => ({ useAuth: () => ({ user: mocks.user }) }));
vi.mock("@/api/collections", () => ({
  listCollections: mocks.listCollections,
  createCollection: mocks.createCollection,
  changeCollectionsVisibility: mocks.changeCollectionsVisibility,
  deleteCollections: mocks.deleteCollections,
}));
vi.mock("@/utils/undoToast", () => ({ undoToast: mocks.undoToast }));
vi.mock("@heroui/react", async (original) => ({ ...(await original<object>()), toast: Object.assign(mocks.toast, { danger: mocks.danger, success: vi.fn() }) }));

const items = [
  makeCollectionSummary({ id: "a", name: "Weeknight dinners", recipeCount: 12, visibility: "public" }),
  makeCollectionSummary({ id: "b", name: "Summer salads", owner: { id: "u2", username: "leo", displayName: "Leo" }, recipeCount: 7, saved: true }),
  { id: "c", name: "Old soups", owner: { id: "u2", username: "leo", displayName: "Leo" }, available: false as const, savedAt: "" },
];

const renderHome = () =>
  render(
    <MemoryRouter initialEntries={["/?view=collections"]}>
      <Routes>
        <Route path="/" element={<CollectionsHome />} />
        <Route path="/collections/:id" element={<p>collection page</p>} />
      </Routes>
    </MemoryRouter>
  );

describe("collections home", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.listCollections.mockResolvedValue(items);
  });

  it("lists own and saved collections with a count line", async () => {
    renderHome();
    expect(await screen.findByText("Weeknight dinners")).toBeTruthy();
    expect(screen.getByText("Summer salads")).toBeTruthy();
    expect(screen.getByText("by Leo · No longer available")).toBeTruthy();
    expect(screen.getByText("3 collections (2 saved) · last changed first")).toBeTruthy();
  });

  it("has a household chip only when the household shares collections, and keeps them out of Saved", async () => {
    renderHome();
    await screen.findByText("Weeknight dinners");
    expect(screen.queryByRole("radio", { name: "Household" })).toBeNull();
    mocks.listCollections.mockResolvedValue([...items, makeCollectionSummary({ id: "d", name: "Christmas menu", owner: { id: "u3", username: "mia", displayName: "Mia" }, visibility: "household", recipeCount: 4 })]);
    cleanup();
    renderHome();
    expect(await screen.findByText("Christmas menu")).toBeTruthy();
    expect(screen.getByText("4 collections (2 saved) · last changed first")).toBeTruthy();
    await userEvent.click(screen.getByRole("radio", { name: "Household" }));
    expect(screen.getByText("Christmas menu")).toBeTruthy();
    expect(screen.queryByText("Summer salads")).toBeNull();
    await userEvent.click(screen.getByRole("radio", { name: "Saved" }));
    expect(screen.queryByText("Christmas menu")).toBeNull();
    expect(screen.getByText("Summer salads")).toBeTruthy();
  });

  it("narrows by source and by name", async () => {
    renderHome();
    await screen.findByText("Weeknight dinners");
    await userEvent.click(screen.getByRole("radio", { name: "Mine" }));
    expect(screen.queryByText("Summer salads")).toBeNull();
    await userEvent.click(screen.getByRole("radio", { name: "Saved" }));
    expect(screen.queryByText("Weeknight dinners")).toBeNull();
    expect(screen.getByText("Summer salads")).toBeTruthy();
    await userEvent.click(screen.getByRole("radio", { name: "All" }));
    await userEvent.type(screen.getByRole("searchbox", { name: "Search collections" }), "salad");
    expect(screen.queryByText("Weeknight dinners")).toBeNull();
    expect(screen.getByText("Summer salads")).toBeTruthy();
  });

  it("says so when the search finds nothing", async () => {
    renderHome();
    await screen.findByText("Weeknight dinners");
    await userEvent.type(screen.getByRole("searchbox", { name: "Search collections" }), "zzz");
    expect(screen.getByRole("heading", { name: "No collections match \"zzz\"" })).toBeTruthy();
  });

  it("offers a new collection only when there is none", async () => {
    renderHome();
    await screen.findByText("Weeknight dinners");
    expect(screen.queryByRole("button", { name: "New collection" })).toBeNull();
    cleanup();
    mocks.listCollections.mockResolvedValue([items[1]]);
    renderHome();
    await screen.findByText("Summer salads");
    expect(screen.queryByRole("button", { name: "New collection" })).toBeNull();
    await userEvent.click(screen.getByRole("radio", { name: "Mine" }));
    expect(screen.getByRole("heading", { name: "No collections of your own yet" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "New collection" })).toBeTruthy();
  });

  it("says that there is none yet, with nothing to filter, count or select", async () => {
    mocks.listCollections.mockResolvedValue([]);
    renderHome();
    expect(await screen.findByRole("heading", { name: "No collections yet" })).toBeTruthy();
    expect(screen.queryByRole("radio", { name: "Mine" })).toBeNull();
    expect(screen.queryByText(/last changed first/)).toBeNull();
    expect(screen.queryByRole("button", { name: "Select collections" })).toBeNull();
  });

  it("creates a collection and opens it", async () => {
    mocks.listCollections.mockResolvedValue([]);
    mocks.createCollection.mockResolvedValue({ id: "new" });
    renderHome();
    await userEvent.click(await screen.findByRole("button", { name: "New collection" }));
    await userEvent.type(await screen.findByLabelText("Name"), "Baking day");
    await userEvent.click(screen.getByRole("button", { name: "Create" }));
    await waitFor(() => expect(mocks.createCollection).toHaveBeenCalledWith({ name: "Baking day", description: "" }));
    expect(await screen.findByText("collection page")).toBeTruthy();
  });

  it("links the compass to Discover", async () => {
    renderHome();
    expect((await screen.findByRole("link", { name: "Open Discover" })).getAttribute("href")).toBe("/discover");
  });
});

describe("selecting several collections", () => {
  const household = makeCollectionSummary({ id: "d", name: "Christmas menu", owner: { id: "u3", username: "mia", displayName: "Mia" }, visibility: "household" });
  const box = (name: string) => screen.getByRole<HTMLInputElement>("checkbox", { name });
  const press = (name: string) => userEvent.click(screen.getByRole("button", { name }));
  const isOff = (name: string) => screen.getByRole<HTMLButtonElement>("button", { name }).disabled;
  const select = async (...names: string[]) => {
    renderHome();
    await userEvent.click(await screen.findByRole("button", { name: "Select collections" }));
    for (const name of names) await userEvent.click(box(name));
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.listCollections.mockResolvedValue([...items, household]);
  });

  it("selects instead of opening, all that the filter shows at once, and Escape ends it", async () => {
    await select("Weeknight dinners");
    expect(screen.getByText("1 selected")).toBeTruthy();
    expect(screen.queryByRole("link", { name: /Weeknight/ })).toBeNull();
    await userEvent.click(screen.getByRole("radio", { name: "Saved" }));
    await press("Select all");
    expect(screen.getByText("3 selected")).toBeTruthy();
    await userEvent.keyboard("{Escape}");
    expect(await screen.findByRole("searchbox", { name: "Search collections" })).toBeTruthy();
  });

  it("offers only what can be done with the selected ones", async () => {
    await select();
    expect([isOff("Visibility"), isOff("Delete")]).toEqual([true, true]);
    await userEvent.click(box("Christmas menu"));
    expect([isOff("Visibility"), isOff("Delete")]).toEqual([true, true]);
    await userEvent.click(box("Old soups"));
    expect([isOff("Visibility"), isOff("Delete")]).toEqual([true, false]);
    await userEvent.click(box("Weeknight dinners"));
    expect([isOff("Visibility"), isOff("Delete")]).toEqual([false, false]);
  });

  it("changes who can see one's own, and takes it back", async () => {
    const before = [{ visibility: "public", collectionIds: ["a"] }];
    mocks.changeCollectionsVisibility.mockResolvedValue({ before });
    await select("Weeknight dinners", "Summer salads");
    await press("Visibility");
    const sheet = await screen.findByRole("dialog", { name: "Who can see it" });
    expect(within(sheet).getByText("For your 1 own collection")).toBeTruthy();
    await userEvent.click(within(sheet).getByRole("option", { name: /Household/ }));
    await waitFor(() => expect(mocks.undoToast).toHaveBeenCalledWith("Visibility of 1 collection changed", expect.any(Function)));
    expect(mocks.changeCollectionsVisibility).toHaveBeenCalledWith([{ visibility: "household", collectionIds: ["a"] }]);
    expect(await screen.findByRole("searchbox")).toBeTruthy();
    mocks.undoToast.mock.calls[0]![1]();
    await waitFor(() => expect(mocks.changeCollectionsVisibility).toHaveBeenLastCalledWith(before));
  });

  it("deletes one's own and takes the others off the saved ones, also those that are gone", async () => {
    mocks.deleteCollections.mockResolvedValue({ deleted: 1, unsaved: 2 });
    await select("Weeknight dinners", "Summer salads", "Old soups");
    await press("Delete");
    const dialog = await screen.findByRole("alertdialog", { name: "Delete 1 collection?" });
    expect(within(dialog).getByText(/“Weeknight dinners” is deleted for good. The recipes in it stay. 2 collections by others only leave/)).toBeTruthy();
    await userEvent.click(within(dialog).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith("1 collection deleted"));
    expect(mocks.deleteCollections).toHaveBeenCalledWith(["a", "b", "c"]);
    expect(mocks.listCollections).toHaveBeenCalledTimes(2);
  });

  it("keeps the selection when one is gone, and loads the list again", async () => {
    mocks.deleteCollections.mockRejectedValue(new ApiRequestError(404, "collections_gone", "gone"));
    await select("Summer salads");
    await press("Delete");
    await userEvent.click(within(await screen.findByRole("alertdialog", { name: "Remove 1 collection from saved?" })).getByRole("button", { name: "Remove" }));
    await waitFor(() => expect(mocks.danger).toHaveBeenCalledWith("One of these collections is gone. Nothing was changed."));
    expect(screen.getByText("1 selected")).toBeTruthy();
    expect(mocks.listCollections).toHaveBeenCalledTimes(2);
  });
});
