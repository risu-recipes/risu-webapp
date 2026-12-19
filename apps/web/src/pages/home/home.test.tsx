import type { PublicUser } from "@risu/shared/user";
import type { RecipeOverview } from "../../models/recipe";
import { deletedUserId } from "@risu/shared/user";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "../../i18n/i18n";
import { makeCategory, makeOverview } from "../../test/recipeFixtures";
import { Home } from "./home";

const mocks = vi.hoisted(() => ({
  user: null as Partial<PublicUser> | null,
  useLibrary: vi.fn(),
}));

vi.mock("../../contexts/authContext", () => ({ useAuth: () => ({ user: mocks.user }) }));
vi.mock("../../hooks/useLibrary", () => ({ useLibrary: mocks.useLibrary }));
vi.mock("../../hooks/useCategories", () => ({ useCategories: () => [makeCategory({ id: "c1", name: "Dinner" })] }));
vi.mock("../../hooks/useLabels", () => ({
  useLabels: () => ({
    labels: [
      { id: "l1", text: "To try", color: "mint", icon: "flag", position: 0 },
      { id: "l2", text: "Verified", color: "sky", icon: "badge", position: 1 },
    ],
    isLoading: false,
  }),
}));

const recipe = (id: string, patch: Partial<RecipeOverview> = {}) =>
  makeOverview({ id, title: id, owner: { id: "u1", username: "jan", displayName: "Jan" }, ...patch });

const recipes = [
  recipe("Soup", { categoryIds: ["c1"], labelIds: ["l1"], visibility: "private" }),
  recipe("Stew", { labelIds: ["l2"] }),
  recipe("Cake", { owner: { id: "u2", username: "leo", displayName: "Leo" }, visibility: "public", saved: true, community: { average: 4.8, count: 3, mine: null } }),
];

const stubs = [{ id: "Salad", title: "Lentil salad", owner: { id: "u3", username: "anna", displayName: "Anna" }, available: false as const, savedAt: "2026-01-01T00:00:00Z" }];

/** The recipe cards; the compass to Discover is a link too */
const recipeLinks = () => screen.getAllByRole("link").filter((link) => link.getAttribute("href")?.startsWith("/recipe/"));

const renderHome = (url = "/") => {
  mocks.useLibrary.mockReturnValue({ recipes, stubs, isLoading: false, isError: false, retry: vi.fn() });
  render(
    <MemoryRouter initialEntries={[url]}>
      <Home />
    </MemoryRouter>
  );
};

describe("home", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.user = { id: "u1" };
  });

  it("lists the recipes with their labels and the owner of other people's", () => {
    renderHome();
    expect(recipeLinks().map((link) => link.getAttribute("href"))).toEqual(["/recipe/Soup", "/recipe/Stew", "/recipe/Cake", "/recipe/Salad"]);
    expect(screen.getAllByRole("img", { name: "To try" })).toHaveLength(1);
    expect(screen.getByRole("link", { name: "by Leo" }).getAttribute("href")).toBe("/u/leo");
    expect(screen.getByText("4 recipes · newest first")).toBeTruthy();
  });

  it("shows the community rating on someone else's recipe and the stub of a saved one that is gone", () => {
    renderHome();
    expect(screen.getByText("★ 4.8")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Lentil salad" })).toBeTruthy();
    expect(screen.getByText("No longer available")).toBeTruthy();
  });

  it("filters by the Saved and Mine chips", async () => {
    renderHome();
    await userEvent.click(screen.getByRole("radio", { name: "Saved" }));
    expect(recipeLinks().map((link) => link.getAttribute("href"))).toEqual(["/recipe/Cake", "/recipe/Salad"]);
    await userEvent.click(screen.getByRole("radio", { name: "Mine" }));
    expect(recipeLinks().map((link) => link.getAttribute("href"))).toEqual(["/recipe/Soup", "/recipe/Stew"]);
  });

  it("hides the stubs while a category narrows the list", async () => {
    renderHome();
    await userEvent.click(screen.getByRole("radio", { name: "Dinner" }));
    expect(screen.queryByRole("heading", { name: "Lentil salad" })).toBeNull();
  });

  it("has no Mine and Saved chips for a visitor", () => {
    mocks.user = null;
    renderHome();
    expect(screen.queryByRole("radio", { name: "Saved" })).toBeNull();
  });

  it("offers Discover and the collections view to someone signed in, not to a visitor", () => {
    renderHome();
    expect(screen.getByRole("link", { name: "Open Discover" }).getAttribute("href")).toBe("/discover");
    expect(screen.getByRole("button", { name: "Collections" })).toBeTruthy();
    cleanup();
    mocks.user = null;
    renderHome();
    expect(screen.queryByRole("link", { name: "Open Discover" })).toBeNull();
  });

  it("does not narrow a visitor's list by labels and visibility from a shared address", () => {
    mocks.user = null;
    renderHome("/?labels=l1&visibility=private");
    const recipeLinks = screen.getAllByRole("link").map((link) => link.getAttribute("href")).filter((href) => href?.startsWith("/recipe/"));
    expect(recipeLinks).toEqual(["/recipe/Soup", "/recipe/Stew", "/recipe/Cake", "/recipe/Salad"]);
  });

  it("does not narrow a visitor's list by the Mine or Saved chip from a shared address", () => {
    mocks.user = null;
    renderHome("/?source=saved");
    const recipeLinks = screen.getAllByRole("link").map((link) => link.getAttribute("href")).filter((href) => href?.startsWith("/recipe/"));
    expect(recipeLinks).toEqual(["/recipe/Soup", "/recipe/Stew", "/recipe/Cake", "/recipe/Salad"]);
  });

  it("names the owner of a deleted account in the app language", async () => {
    mocks.useLibrary.mockReturnValue({
      recipes: [recipe("Cake", { owner: { id: deletedUserId, username: "deleted-user", displayName: "Deleted user" }, visibility: "public" })],
      stubs: [],
      isLoading: false,
      isError: false,
      retry: vi.fn(),
    });
    await i18n.changeLanguage("de");
    try {
      render(
        <MemoryRouter>
          <Home />
        </MemoryRouter>
      );
      expect(screen.getByText("von Gelöschter Nutzer")).toBeTruthy();
    } finally {
      await i18n.changeLanguage("en");
    }
  });

  it("filters by the category chip", async () => {
    renderHome();
    await userEvent.click(screen.getByRole("radio", { name: "Dinner" }));
    expect(recipeLinks().map((link) => link.getAttribute("href"))).toEqual(["/recipe/Soup"]);
  });

  it("filters by a label chosen in the filter sheet", async () => {
    renderHome();
    await userEvent.click(screen.getByRole("button", { name: "Filter and sort" }));
    await userEvent.click(await screen.findByRole("button", { name: "Verified" }));
    expect(screen.getByRole("button", { name: "Show 1 recipe" })).toBeTruthy();
  });

  it("marks the filter button while a filter is active", async () => {
    renderHome();
    expect(screen.getByRole("button", { name: "Filter and sort" })).toBeTruthy();
    expect(screen.queryByTestId("filter-active-dot")).toBeNull();
    cleanup();
    renderHome("/?difficulty=hard");
    expect(screen.getByRole("button", { name: "Filter and sort (active)" })).toBeTruthy();
    expect(screen.getByTestId("filter-active-dot")).toBeTruthy();
  });

  it("does not mark the filter button for a search text alone", () => {
    renderHome("/?q=soup");
    expect(screen.queryByTestId("filter-active-dot")).toBeNull();
  });

  it("takes the search from the URL and clears it from the empty state", async () => {
    renderHome("/?q=lasagne");
    expect(screen.getByRole("heading", { name: "No recipes match \"lasagne\"" })).toBeTruthy();
    // The search field has a clear button too; the one of the empty state comes last
    await userEvent.click(screen.getAllByRole("button", { name: "Clear search" }).at(-1)!);
    await waitFor(() => expect(recipeLinks()).toHaveLength(4));
  });

  it("invites a user without recipes to add one and hides the filters", () => {
    mocks.useLibrary.mockReturnValue({ recipes: [], stubs: [], isLoading: false, isError: false, retry: vi.fn() });
    render(
      <MemoryRouter>
        <Home />
      </MemoryRouter>
    );
    expect(screen.getByRole("heading", { name: "No recipes yet" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Add recipe" })).toBeTruthy();
    expect(screen.queryByRole("radio", { name: "All" })).toBeNull();
  });

  it("shows loading cards instead of the empty state while the recipes load", () => {
    mocks.useLibrary.mockReturnValue({ recipes: [], stubs: [], isLoading: true, isError: false, retry: vi.fn() });
    render(
      <MemoryRouter>
        <Home />
      </MemoryRouter>
    );
    expect(screen.queryByRole("heading", { name: "No recipes yet" })).toBeNull();
  });

  it("offers a try again button when loading failed", () => {
    mocks.useLibrary.mockReturnValue({ recipes: [], stubs: [], isLoading: false, isError: true, retry: vi.fn() });
    render(
      <MemoryRouter>
        <Home />
      </MemoryRouter>
    );
    expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
  });
});
