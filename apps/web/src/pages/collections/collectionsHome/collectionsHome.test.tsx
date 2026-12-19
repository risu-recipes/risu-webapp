import type { PublicUser } from "@risu/shared/user";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeCollectionSummary } from "../../../test/collectionFixtures";
import { CollectionsHome } from "./collectionsHome";

const mocks = vi.hoisted(() => ({ user: { id: "u1" } as Partial<PublicUser>, listCollections: vi.fn(), createCollection: vi.fn() }));

vi.mock("../../../contexts/authContext", () => ({ useAuth: () => ({ user: mocks.user }) }));
vi.mock("../../../api/collections", () => ({ listCollections: mocks.listCollections, createCollection: mocks.createCollection }));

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

  it("creates a collection and opens it", async () => {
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
