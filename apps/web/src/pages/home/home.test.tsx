import type { PublicUser } from "@risu/shared/user";
import type { RecipeOverview } from "@/models/recipe";
import { deletedUserId } from "@risu/shared/user";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { refreshAi } from "@/hooks/useAi";
import { i18n } from "@/i18n/i18n";
import { makeCategory, makeOverview } from "@/test/recipeFixtures";
import { Home } from "./home";

const mocks = vi.hoisted(() => ({
  getAi: vi.fn(async () => ({ available: false })),
  user: null as Partial<PublicUser> | null,
  useLibrary: vi.fn(),
}));

vi.mock("@/contexts/authContext", () => ({ useAuth: () => ({ user: mocks.user }) }));
vi.mock("@/api/ai", () => ({ getAi: mocks.getAi }));
vi.mock("@/hooks/useLibrary", () => ({ useLibrary: mocks.useLibrary }));
vi.mock("@/hooks/useCategories", () => ({ useCategories: () => [makeCategory({ id: "c1", name: "Dinner" })] }));
vi.mock("@/hooks/useLabels", () => ({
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
    localStorage.clear();
    mocks.user = { id: "u1" };
  });

  it("lists the recipes with their labels and the owner of other people's", () => {
    renderHome();
    expect(recipeLinks().map((link) => link.getAttribute("href"))).toEqual(["/recipe/Soup", "/recipe/Stew", "/recipe/Cake", "/recipe/Salad"]);
    expect(screen.getAllByRole("img", { name: "To try" })).toHaveLength(1);
    expect(screen.getByText("by Leo")).toBeTruthy();
    expect(screen.getByText("4 recipes · newest first")).toBeTruthy();
  });

  it("shows the community rating on someone else's recipe and the stub of a saved one that is gone", () => {
    renderHome();
    expect(screen.getByText("★ 4.8")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Lentil salad" })).toBeTruthy();
    expect(screen.getByText("No longer available")).toBeTruthy();
  });

  it("starts as a list, a row being one link, and shows the same recipes and facts as cards", async () => {
    renderHome();
    expect(recipeLinks().map((link) => link.getAttribute("href"))).toEqual(["/recipe/Soup", "/recipe/Stew", "/recipe/Cake", "/recipe/Salad"]);
    const [soup, , cake, stub] = recipeLinks();
    expect(within(soup).getByRole("img", { name: "To try" })).toBeTruthy();
    expect(within(soup).getByRole("img", { name: "Private" })).toBeTruthy();
    expect(cake.textContent).toContain("by Leo");
    expect(cake.textContent).toContain("★ 4.8");
    expect(screen.queryByRole("link", { name: "by Leo" })).toBeNull();
    expect(stub.textContent).toContain("Lentil salad");
    expect(stub.textContent).toContain("No longer available");
    await userEvent.click(screen.getByRole("button", { name: "Show as cards" }));
    expect(screen.getByRole("link", { name: "by Leo" }).getAttribute("href")).toBe("/u/leo");
    cleanup();
    renderHome();
    expect(screen.getByRole("button", { name: "Show as list" })).toBeTruthy();
    expect(recipeLinks().map((link) => link.getAttribute("href"))).toEqual(["/recipe/Soup", "/recipe/Stew", "/recipe/Cake", "/recipe/Salad"]);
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

  it("offers Discover, the collections view and \"What can I cook?\" to someone signed in, not to a visitor", () => {
    renderHome();
    expect(screen.getByRole("link", { name: "Open Discover" }).getAttribute("href")).toBe("/discover");
    expect(screen.getByRole("button", { name: "Collections" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "What can I cook?" }).getAttribute("href")).toBe("/what-can-i-cook");
    cleanup();
    mocks.user = null;
    renderHome();
    expect(screen.queryByRole("link", { name: "Open Discover" })).toBeNull();
    expect(screen.queryByRole("link", { name: "What can I cook?" })).toBeNull();
  });

  it("offers the AI chat only where the server has AI, and never to a visitor", async () => {
    refreshAi();
    mocks.getAi.mockResolvedValue({ available: true });
    renderHome();
    expect((await screen.findByRole("link", { name: "AI chat" })).getAttribute("href")).toBe("/ai-chat");
    cleanup();
    mocks.user = null;
    renderHome();
    expect(screen.queryByRole("link", { name: "AI chat" })).toBeNull();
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

  it("does not mark the filter button for a category or source chosen under the search", async () => {
    renderHome();
    await userEvent.click(screen.getByRole("radio", { name: "Dinner" }));
    expect(screen.queryByTestId("filter-active-dot")).toBeNull();
    cleanup();
    renderHome("/?source=mine");
    expect(screen.queryByTestId("filter-active-dot")).toBeNull();
  });

  it("opens the filter sheet without focusing or emptying the search", async () => {
    renderHome();
    const search = screen.getByRole("searchbox", { name: "Search recipes" });
    await userEvent.type(search, "soup");
    search.blur();
    await userEvent.click(screen.getByRole("button", { name: "Filter and sort" }));
    expect(await screen.findByRole("dialog")).toBeTruthy();
    expect(document.activeElement).not.toBe(search);
    expect((search as HTMLInputElement).value).toBe("soup");
  });

  it("closes the keyboard when the list is dragged while searching", async () => {
    renderHome();
    const search = screen.getByRole("searchbox", { name: "Search recipes" });
    await userEvent.click(search);
    fireEvent.touchMove(document.body);
    expect(document.activeElement).not.toBe(search);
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
    expect(screen.getByRole("button", { name: "Add recipe" })).toBeTruthy();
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

  it("shows placeholder chips instead of the categories while the recipes load", () => {
    mocks.useLibrary.mockReturnValue({ recipes: [], stubs: [], isLoading: true, isError: false, retry: vi.fn() });
    render(
      <MemoryRouter>
        <Home />
      </MemoryRouter>
    );
    expect(screen.queryByRole("radio", { name: "Dinner" })).toBeNull();
    expect(screen.getAllByRole("status", { name: "Loading" }).some((status) => status.querySelector(".skeleton.rounded-3xl"))).toBe(true);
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

  describe("long libraries", () => {
    const many = Array.from({ length: 70 }, (_, index) => recipe(`R${String(index).padStart(2, "0")}`));
    let callbacks: (() => void)[] = [];

    class FakeObserver {
      private readonly callback: IntersectionObserverCallback;
      private isLive = true;
      constructor(callback: IntersectionObserverCallback) {
        this.callback = callback;
        callbacks.push(() => {
          if (this.isLive) this.callback([{ isIntersecting: true } as IntersectionObserverEntry], this as unknown as IntersectionObserver);
        });
      }

      observe() {}
      disconnect() {
        this.isLive = false;
      }
    }

    beforeEach(() => {
      callbacks = [];
      sessionStorage.clear();
      vi.stubGlobal("IntersectionObserver", FakeObserver);
    });
    afterEach(() => vi.unstubAllGlobals());

    const renderMany = () => {
      mocks.useLibrary.mockReturnValue({ recipes: many, stubs, isLoading: false, isError: false, retry: vi.fn() });
      render(<MemoryRouter><Home /></MemoryRouter>);
    };
    const reachEnd = () => act(() => callbacks.forEach((callback) => callback()));

    it("renders the first 30 cards, adds more near the end, and shows the gone ones last", () => {
      renderMany();
      expect(recipeLinks()).toHaveLength(30);
      expect(screen.getByRole("status").textContent).toBe("Showing 30 of 70 recipes");
      expect(screen.queryByText("No longer available")).toBeNull();
      reachEnd();
      expect(recipeLinks()).toHaveLength(60);
      reachEnd();
      expect(recipeLinks()).toHaveLength(71);
      expect(screen.getByText("No longer available")).toBeTruthy();
      expect(screen.queryByRole("status")).toBeNull();
    });

    it("goes back to the first 30 when the search changes", async () => {
      renderMany();
      reachEnd();
      expect(recipeLinks()).toHaveLength(60);
      await userEvent.type(screen.getByRole("searchbox", { name: "Search recipes" }), "R1");
      await waitFor(() => expect(recipeLinks().length).toBeLessThan(30));
      await userEvent.clear(screen.getByRole("searchbox", { name: "Search recipes" }));
      await waitFor(() => expect(recipeLinks()).toHaveLength(30));
    });
  });
});
