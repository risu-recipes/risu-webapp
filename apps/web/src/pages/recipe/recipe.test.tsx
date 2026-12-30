import type { PublicUser } from "@risu/shared/user";
import type { FC } from "react";
import type { Recipe } from "@/models/recipe";
import { deletedUserId } from "@risu/shared/user";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { refreshAi } from "@/hooks/useAi";
import { i18n } from "@/i18n/i18n";
import { kitchenFoodList } from "@/test/foodFixtures";
import { makeOverview, makeRecipe } from "@/test/recipeFixtures";
import { forgetLogged, rememberLogged } from "@/utils/recipeUtils/cookedToday";
import { PRINT_REQUEST_EVENT } from "./print/printRequest";
import { RecipeRoute } from "./recipe";

const mocks = vi.hoisted(() => ({
  getAi: vi.fn(async () => ({ available: false })),
  user: null as Partial<PublicUser> | null,
  useRecipe: vi.fn(),
  deleteRecipe: vi.fn(),
  updateRecipe: vi.fn(),
  listRecipeShareLinks: vi.fn(),
  reload: vi.fn(),
  setRecipeLabels: vi.fn(),
  listSaved: vi.fn(),
  saveRecipe: vi.fn(),
  unsaveRecipe: vi.fn(),
  listRecipeCollections: vi.fn(),
  copyRecipe: vi.fn(),
  createReport: vi.fn(),
  rateRecipe: vi.fn(),
  cookedNow: vi.fn(),
  toast: Object.assign(vi.fn(), { success: vi.fn(), danger: vi.fn(), close: vi.fn() }),
  getFoodNames: vi.fn(),
  getStaples: vi.fn(),
  getSimilarRecipes: vi.fn(),
}));

vi.mock("@/contexts/authContext", () => ({ useAuth: () => ({ user: mocks.user, userLoggedIn: mocks.user !== null }) }));
vi.mock("@/contexts/shoppingListContext", () => ({
  useShoppingList: () => ({ list: null, addRecipe: vi.fn() }),
}));
vi.mock("@/hooks/useRecipe", () => ({ useRecipe: mocks.useRecipe }));
vi.mock("@/hooks/useLabels", () => ({
  useLabels: () => ({
    labels: [
      { id: "l1", text: "To try", color: "mint", icon: "flag", position: 0 },
      { id: "l2", text: "Quick", color: "sky", icon: "flag", position: 1 },
    ],
    isLoading: false,
  }),
}));
vi.mock("@/hooks/useCooked", () => ({
  useCooked: () => ({
    events: [
      { id: "e1", cookedAt: new Date(2025, 10, 24, 12).toISOString() },
      { id: "e2", cookedAt: new Date(2025, 11, 1, 12).toISOString() },
    ],
    cookedNow: mocks.cookedNow,
  }),
}));
vi.mock("@/api/recipes", () => ({
  deleteRecipe: mocks.deleteRecipe,
  updateRecipe: mocks.updateRecipe,
  setRecipeLabels: mocks.setRecipeLabels,
}));
vi.mock("@/api/saved", () => ({
  listSaved: mocks.listSaved,
  saveRecipe: mocks.saveRecipe,
  unsaveRecipe: mocks.unsaveRecipe,
  copyRecipe: mocks.copyRecipe,
  requestPublic: vi.fn(),
}));
vi.mock("@/api/ai", () => ({ getAi: mocks.getAi }));
vi.mock("@/api/collections", () => ({
  listRecipeCollections: mocks.listRecipeCollections,
  addCollectionRecipe: vi.fn(),
  removeCollectionRecipe: vi.fn(),
  createCollection: vi.fn(),
}));
vi.mock("@/api/ratings", () => ({ rateRecipe: mocks.rateRecipe, unrateRecipe: vi.fn() }));
vi.mock("@/api/reports", () => ({ createReport: mocks.createReport }));
vi.mock("@/api/foods", () => ({ getFoodNames: mocks.getFoodNames }));
vi.mock("@/api/cook", () => ({ getStaples: mocks.getStaples, getSimilarRecipes: mocks.getSimilarRecipes }));
vi.mock("@/api/shareLinks", () => ({
  listRecipeShareLinks: mocks.listRecipeShareLinks,
  createShareLink: vi.fn(),
  revokeShareLink: vi.fn(),
}));
vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<object>()), toast: mocks.toast }));

const loaded = (recipe: Recipe) => mocks.useRecipe.mockReturnValue({ recipe, isLoading: false, error: null, retry: vi.fn(), reload: mocks.reload });

const SearchOf: FC = () => <p>Recipe list{useLocation().search}</p>;

/** `before` are the pages opened in the app before the recipe */
const renderPage = (before: string[] = [], at = "/recipe/r1") =>
  render(
    <MemoryRouter initialEntries={[...before, at]} initialIndex={before.length}>
      <Routes>
        <Route path="/" element={<SearchOf />} />
        <Route path="/discover" element={<p>Discover</p>} />
        <Route path="/ai-chat" element={<p>AI chat</p>} />
        <Route path="/recipe/:id" element={<RecipeRoute />} />
      </Routes>
    </MemoryRouter>
  );

const soup = makeRecipe({
  id: "r1",
  title: "Soup",
  description: "Warm and quick.",
  owner: { id: "u1", username: "jan", displayName: "Jan" },
  visibility: "private",
  labelIds: ["l1"],
  rating: 4,
  amountsTo: { amount: 2, unit: "servings" },
  ingredientCategories: [{ name: "", ingredients: [{ id: "i1", name: "Flour", amount: 1, unit: "lb" }] }],
  stepCategories: [{ name: "", steps: [{ id: "s1", text: "Stir.", ingredientRefs: [] }] }],
});

describe("recipeView", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.listRecipeCollections.mockResolvedValue([]);
    localStorage.clear();
    mocks.user = { id: "u1", units: "original" };
    mocks.listSaved.mockResolvedValue([]);
    mocks.getSimilarRecipes.mockResolvedValue({ picked: [], matches: [] });
    loaded(soup);
  });

  it("ends with recipes like it", async () => {
    mocks.getSimilarRecipes.mockResolvedValue({ picked: [], matches: [{ recipe: makeOverview({ id: "r2", title: "Stew" }), shares: ["leek"] }] });
    renderPage();
    const more = await screen.findByRole("region", { name: "More like this" });
    expect(within(more).getByRole("link", { name: /Stew/ }).getAttribute("href")).toBe("/recipe/r2");
    expect(mocks.getSimilarRecipes).toHaveBeenCalledWith(["r1"], { limit: 8 });
  });

  it("shows the recipe's skeleton while it loads", () => {
    mocks.useRecipe.mockReturnValue({ recipe: null, isLoading: true, error: null, retry: vi.fn(), reload: mocks.reload });
    renderPage();
    expect(screen.getByRole("status", { name: "Loading" })).toBeTruthy();
    expect(screen.queryByRole("heading")).toBeNull();
  });

  it("shows what you have above the ingredients and steps when opened from the results, so the steps tab has it too", async () => {
    mocks.getFoodNames.mockResolvedValue(kitchenFoodList);
    mocks.getStaples.mockResolvedValue({ foodIds: [], household: false });
    loaded({ ...soup, ingredientFoods: { i1: { id: "flour", name: "Flour", image: null, aisle: "other", chosen: false } } });
    renderPage([], "/recipe/r1?have=egg&tab=steps");
    expect(await screen.findByText("You have 0 of 1.")).toBeTruthy();
    expect(screen.getByText("Stir.")).toBeTruthy();
  });

  it("shows the own recipe with its labels, visibility, rating, cooked count and edit button", () => {
    renderPage();
    expect(screen.getByRole("heading", { name: "Soup" })).toBeTruthy();
    expect(screen.getByText("To try")).toBeTruthy();
    expect(screen.getByText("Private")).toBeTruthy();
    expect(screen.getByText("★ 4.0")).toBeTruthy();
    expect(screen.getByText("Cooked 2×")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Edit recipe" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Add to shopping list" })).toBeTruthy();
    // The sticky "Start cooking" bar ends this page
    expect(screen.queryByTestId("page-footer")).toBeNull();
  });

  it("warns of what does not suit the viewer, and says nothing when all of it does", () => {
    const { unmount } = renderPage();
    expect(screen.queryByText("Does not suit you:")).toBeNull();
    unmount();
    loaded({ ...soup, unsuitable: ["meat", "sesame"] });
    renderPage();
    expect(screen.getByText("Does not suit you:").parentElement!.textContent).toBe("Does not suit you:Meat, sesame");
  });

  it("does not repeat \"servings\" as the unit next to the servings stepper, but names other units", () => {
    renderPage();
    expect(screen.getByRole("textbox", { name: "Servings" })).toBeTruthy();
    expect(screen.queryByText("· servings")).toBeNull();
    loaded({ ...soup, amountsTo: { amount: 1, unit: "cake" } });
    renderPage();
    expect(screen.getByText("· cake")).toBeTruthy();
  });

  it("scales by a factor (x1, x2) when the recipe does not say what it makes", async () => {
    loaded({ ...soup, amountsTo: { amount: 0, unit: "" } });
    renderPage();
    const field = screen.getByRole("textbox", { name: "Amount" });
    expect((field as HTMLInputElement).value).toBe("1");
    expect(screen.getByText("×")).toBeTruthy();
    expect(screen.queryByRole("textbox", { name: "Servings" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: /Increase/ }));
    expect((screen.getByRole("textbox", { name: "Amount" }) as HTMLInputElement).value).toBe("1.5");
  });

  it("draws unnamed groups without empty headings or duplicate keys", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    loaded({
      ...soup,
      ingredientCategories: [
        { name: "", ingredients: [{ id: "i1", name: "Flour", amount: 1, unit: "lb" }] },
        { name: "", ingredients: [{ id: "i2", name: "Salt", amount: 1, unit: "pinch" }] },
      ],
      stepCategories: [
        { name: "", steps: [{ id: "s1", text: "Stir.", ingredientRefs: [] }] },
        { name: "", steps: [{ id: "s2", text: "Serve.", ingredientRefs: [] }] },
      ],
    });
    renderPage();
    expect(screen.getByText("Serve.")).toBeTruthy();
    expect(screen.queryAllByRole("heading", { level: 3 }).filter((heading) => heading.textContent === "")).toHaveLength(0);
    expect(error.mock.calls.flat().join(" ")).not.toMatch(/same key/);
    error.mockRestore();
  });

  it("goes back to where the recipe was opened from, keeping the search there", async () => {
    renderPage(["/?q=soup"]);
    await userEvent.click(screen.getAllByRole("button", { name: "Back" })[0]);
    expect(await screen.findByText("Recipe list?q=soup")).toBeTruthy();
  });

  it("goes back to Discover when the recipe was opened from there", async () => {
    renderPage(["/discover"]);
    await userEvent.click(screen.getAllByRole("button", { name: "Back" })[0]);
    expect(await screen.findByText("Discover")).toBeTruthy();
  });

  it("goes back to the recipe list when the app was opened on the recipe", async () => {
    renderPage();
    await userEvent.click(screen.getAllByRole("button", { name: "Back" })[0]);
    expect(await screen.findByText("Recipe list")).toBeTruthy();
  });

  it("shows amounts in the unit system of the account", () => {
    mocks.user = { id: "u1", units: "metric" };
    renderPage();
    expect(screen.getByText("455 g")).toBeTruthy();
  });

  it("names the owner of someone else's recipe and hides the owner's own rating and edit button", () => {
    mocks.user = { id: "u2", units: "original" };
    loaded({ ...soup, rating: null, visibility: "public" });
    renderPage();
    expect(screen.getByText("by Jan")).toBeTruthy();
    expect(screen.queryByText("Rating")).toBeNull();
    expect(screen.queryByRole("button", { name: "Edit recipe" })).toBeNull();
  });

  it("names the owner of a deleted account in the app language", async () => {
    mocks.user = { id: "u2", units: "original" };
    loaded({ ...soup, rating: null, visibility: "public", owner: { id: deletedUserId, username: "deleted-user", displayName: "Deleted user" } });
    await i18n.changeLanguage("de");
    try {
      renderPage();
      expect(screen.getByText("von Gelöschter Nutzer")).toBeTruthy();
    } finally {
      await i18n.changeLanguage("en");
    }
  });

  it("lets a visitor read a public recipe without any button to change something", () => {
    mocks.user = null;
    loaded({ ...soup, visibility: "public", labelIds: [], lastCookedAt: null });
    renderPage();
    expect(screen.getByRole("heading", { name: "Soup" })).toBeTruthy();
    expect(screen.getByText("by Jan")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "More" })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Cooked/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Add to shopping list" })).toBeNull();
    expect(screen.getByText("Log in to collect recipes, plan your meals and keep a shopping list.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Log in" }).getAttribute("href")).toMatch(/^\/login\?returnTo=/);
  });

  it("gives a visitor a Print button and a signed-in user only the one in the menu", async () => {
    const onPrint = vi.fn();
    window.addEventListener(PRINT_REQUEST_EVENT, onPrint);
    try {
      mocks.user = null;
      loaded({ ...soup, visibility: "public", labelIds: [], lastCookedAt: null });
      const { unmount } = renderPage();
      await userEvent.click(screen.getByRole("button", { name: "Print" }));
      expect(onPrint).toHaveBeenCalledTimes(1);
      unmount();
      mocks.user = { id: "u1", units: "original" };
      renderPage();
      expect(screen.queryByRole("button", { name: "Print" })).toBeNull();
    } finally {
      window.removeEventListener(PRINT_REQUEST_EVENT, onPrint);
    }
  });

  it("does not offer the login to someone signed in", () => {
    loaded({ ...soup, visibility: "public", labelIds: [], lastCookedAt: null });
    renderPage();
    expect(screen.queryByRole("link", { name: "Log in" })).toBeNull();
  });

  it("says a recipe it cannot load is not available, without claiming it was deleted", async () => {
    mocks.useRecipe.mockReturnValue({ recipe: null, isLoading: false, error: "not-found", retry: vi.fn(), reload: vi.fn() });
    renderPage();
    expect(await screen.findByRole("heading", { name: "This recipe is not available" })).toBeTruthy();
  });

  it("offers a saved recipe that is not available anymore to ask for or remove", async () => {
    mocks.listSaved.mockResolvedValue([
      { recipeId: "r1", title: "Soup", owner: { id: "u2", username: "anna", displayName: "Anna" }, available: false, savedAt: "2026-01-01T00:00:00Z", requestedAt: null, deletedAt: null, askable: true },
    ]);
    mocks.useRecipe.mockReturnValue({ recipe: null, isLoading: false, error: "not-found", retry: vi.fn(), reload: vi.fn() });
    renderPage();
    expect(await screen.findByRole("heading", { name: "This recipe is no longer available" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Ask Anna to make it public again" })).toBeTruthy();
  });

  describe("someone else's public recipe", () => {
    const others = () =>
      makeRecipe({
        ...soup,
        owner: { id: "u2", username: "leo", displayName: "Leo" },
        visibility: "public",
        rating: null,
        community: { average: 4.8, count: 5, mine: 3 },
      });

    beforeEach(() => {
      mocks.user = { id: "u1", units: "original" };
      loaded(others());
    });

    it("shows the community rating and the viewer's own stars", () => {
      renderPage();
      expect(screen.getByText("Community")).toBeTruthy();
      expect(screen.getByText("★ 4.8")).toBeTruthy();
      expect(screen.getByRole("button", { name: "3 stars" }).getAttribute("aria-pressed")).toBe("true");
    });

    it("rates the recipe and reloads it", async () => {
      mocks.rateRecipe.mockResolvedValue({});
      renderPage();
      await userEvent.click(screen.getByRole("button", { name: "5 stars" }));
      expect(mocks.rateRecipe).toHaveBeenCalledWith("r1", 5);
      expect(mocks.reload).toHaveBeenCalled();
    });

    it("opens the Save to sheet with the bookmark and saves from its top", async () => {
      mocks.saveRecipe.mockResolvedValue({});
      renderPage();
      await userEvent.click(screen.getByRole("button", { name: "Save to" }));
      expect(mocks.saveRecipe).not.toHaveBeenCalled();
      await userEvent.click(await screen.findByRole("button", { name: "Save recipe" }));
      expect(mocks.saveRecipe).toHaveBeenCalledWith("r1");
      expect(mocks.reload).toHaveBeenCalled();
    });

    it("makes a copy from the actions sheet and opens it", async () => {
      mocks.copyRecipe.mockResolvedValue({ id: "copy1" });
      renderPage();
      await userEvent.click(screen.getByRole("button", { name: "More" }));
      await userEvent.click(await screen.findByRole("option", { name: /Make a copy/ }));
      expect(mocks.copyRecipe).toHaveBeenCalledWith("r1");
    });

    it("leads to the copy the viewer already has, and still makes another one", async () => {
      loaded({ ...others(), myCopyId: "copy1" });
      mocks.copyRecipe.mockResolvedValue({ id: "copy2" });
      renderPage();
      await userEvent.click(screen.getByRole("button", { name: "More" }));
      expect(await screen.findByRole("option", { name: "Open your copy" })).toBeTruthy();
      await userEvent.click(screen.getByRole("option", { name: "Make another copy" }));
      expect(mocks.copyRecipe).toHaveBeenCalledWith("r1");
    });

    it("reports the recipe from the actions sheet", async () => {
      mocks.createReport.mockResolvedValue({ id: "x", createdAt: "" });
      renderPage();
      await userEvent.click(screen.getByRole("button", { name: "More" }));
      await userEvent.click(await screen.findByRole("option", { name: "Report recipe" }));
      await userEvent.click(await screen.findByRole("button", { name: "Send report" }));
      expect(mocks.createReport).toHaveBeenCalledWith({ targetType: "recipe", targetId: "r1", reason: "spam", note: undefined });
    });

    it("offers to remove the recipe from the actions sheet only while it is saved", async () => {
      loaded({ ...others(), saved: true });
      const { unmount } = renderPage();
      await userEvent.click(screen.getByRole("button", { name: "More" }));
      expect(await screen.findByRole("option", { name: "Report recipe" })).toBeTruthy();
      await userEvent.click(screen.getByRole("option", { name: "Remove from saved" }));
      expect(mocks.unsaveRecipe).toHaveBeenCalledWith("r1");
      unmount();
      loaded(others());
      renderPage();
      await userEvent.click(screen.getByRole("button", { name: "More" }));
      await screen.findByRole("option", { name: "Report recipe" });
      expect(screen.queryByRole("option", { name: "Remove from saved" })).toBeNull();
    });

    it("names an owner whose account is gone in the app language in the report sheet", async () => {
      loaded({ ...others(), owner: { id: deletedUserId, username: "deleted-user", displayName: "Deleted user" } });
      await i18n.changeLanguage("de");
      try {
        renderPage();
        await userEvent.click(screen.getByRole("button", { name: "Mehr" }));
        await userEvent.click(await screen.findByRole("option", { name: "Rezept melden" }));
        expect(await screen.findByText("Soup von Gelöschter Nutzer")).toBeTruthy();
      } finally {
        await i18n.changeLanguage("en");
      }
    });

    it("has no rating, save or copy for a visitor", () => {
      mocks.user = null;
      renderPage();
      expect(screen.getByText("★ 4.8")).toBeTruthy();
      expect(screen.queryByRole("button", { name: "3 stars" })).toBeNull();
      expect(screen.queryByRole("button", { name: "Save to" })).toBeNull();
    });

    it("has none of them on a household recipe", () => {
      loaded({ ...others(), visibility: "household" });
      renderPage();
      expect(screen.queryByText("Community")).toBeNull();
      expect(screen.queryByRole("button", { name: "Save to" })).toBeNull();
      expect(screen.queryByRole("button", { name: "3 stars" })).toBeNull();
    });

    it("still lets the viewer remove a saved recipe that is now only shared with the household", async () => {
      mocks.unsaveRecipe.mockResolvedValue(undefined);
      loaded({ ...others(), visibility: "household", saved: true });
      renderPage();
      await userEvent.click(screen.getByRole("button", { name: "Save to" }));
      await userEvent.click(await screen.findByRole("button", { name: "Save recipe" }));
      expect(mocks.unsaveRecipe).toHaveBeenCalledWith("r1");
      await userEvent.click(screen.getByRole("button", { name: "Done" }));
      await userEvent.click(screen.getByRole("button", { name: "More" }));
      expect(screen.queryByRole("option", { name: "Report recipe" })).toBeNull();
    });
  });

  it("says what a copy is based on, with links to the original while it is available and to its owner", () => {
    loaded({ ...soup, basedOn: { recipeId: "orig", ownerId: "u2", title: "Miso ramen", ownerName: "Leo", ownerUsername: "leo", available: true, serverKey: null } });
    renderPage();
    expect(screen.getByRole("link", { name: "Miso ramen" }).getAttribute("href")).toBe("/recipe/orig");
    expect(screen.getByRole("link", { name: "Leo" }).getAttribute("href")).toBe("/u/leo");
  });

  it("changes the visibility from the actions sheet", async () => {
    mocks.updateRecipe.mockResolvedValue(soup);
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "More" }));
    const row = await screen.findByRole("option", { name: /^Visibility/ });
    expect(row.textContent).toContain("Private");
    await userEvent.click(row);
    const sheet = await screen.findByRole("listbox", { name: "Who can see it" });
    expect((await within(sheet).findByRole("option", { name: /^Household/ })).textContent).toContain("Only people in your household can see it.");
    await userEvent.click(within(sheet).getByRole("option", { name: /^Household/ }));
    expect(mocks.updateRecipe).toHaveBeenCalledWith("r1", expect.objectContaining({ visibility: "household" }), soup.updatedAt);
  });

  it("opens the actions without a title: tiles for every day, labels in their own colour, rows, and the red delete in a card of its own", async () => {
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "More" }));
    const dialog = await screen.findByRole("dialog", { name: "Soup" });
    expect(within(dialog).getByRole("heading", { name: "Soup" }).className).toContain("sr-only");
    const chip = within(dialog).getByRole("button", { name: "To try" });
    expect(chip.getAttribute("data-tint")).toBeTruthy();
    const tiles = within(within(dialog).getByRole("group", { name: "Daily actions" })).getAllByRole("button").map((tile) => tile.textContent);
    expect(tiles).toEqual(["Cooked it", "Plan", "Collect", "Share"]);
    const rows = within(within(dialog).getByRole("listbox", { name: "More actions" })).getAllByRole("option").map((row) => row.getAttribute("data-key"));
    expect(rows).toEqual(["visibility", "copy", "print", "export"]);
    const remove = within(dialog).getByRole("listbox", { name: "Delete recipe" });
    expect(within(remove).getAllByRole("option")).toHaveLength(1);
  });

  it("says on that tile when it was already marked earlier today", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date(2026, 11, 19, 18) });
    try {
      rememberLogged("r1", "e9", new Date(2026, 11, 19, 10));
      renderPage();
      await userEvent.click(screen.getByRole("button", { name: "More" }));
      expect((await screen.findByRole("button", { name: /^Cooked it/ })).textContent).toContain("Today");
    } finally {
      vi.useRealTimers();
      forgetLogged("r1", "e9");
    }
  });

  it("marks the recipe as cooked from the actions sheet and closes it", async () => {
    mocks.cookedNow.mockResolvedValue(undefined);
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "More" }));
    const tile = await screen.findByRole("button", { name: "Cooked it" });
    await userEvent.click(tile);
    expect(mocks.cookedNow).toHaveBeenCalledOnce();
    await waitFor(() => expect(screen.queryByRole("button", { name: "Cooked it" })).toBeNull());
  });

  it("cannot mark the recipe as cooked again within the hour", async () => {
    rememberLogged("r1", "e9");
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "More" }));
    const tile = await screen.findByRole("button", { name: "Cooked" });
    expect(tile.hasAttribute("disabled")).toBe(true);
    await userEvent.click(tile);
    expect(mocks.cookedNow).not.toHaveBeenCalled();
    forgetLogged("r1", "e9");
  });

  it("lets the owner make a copy of their own recipe, for a variant", async () => {
    mocks.copyRecipe.mockResolvedValue({ id: "copy1" });
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "More" }));
    await userEvent.click(await screen.findByRole("option", { name: /Make a copy/ }));
    expect(mocks.copyRecipe).toHaveBeenCalledWith("r1");
  });

  it("opens the AI chat with the recipe, only where the server has AI", async () => {
    refreshAi();
    const first = renderPage();
    await userEvent.click(screen.getByRole("button", { name: "More" }));
    await screen.findByRole("option", { name: /Make a copy/ });
    expect(screen.queryByRole("option", { name: "Edit with AI" })).toBeNull();
    first.unmount();
    mocks.getAi.mockResolvedValue({ available: true });
    refreshAi();
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "More" }));
    await userEvent.click(await screen.findByRole("option", { name: "Edit with AI" }));
    expect(screen.getByText("AI chat")).toBeTruthy();
    expect(JSON.parse(localStorage.getItem("risu.aiChat")!).attached).toMatchObject({ id: "r1", ownerName: null });
  });

  it("prints from the actions sheet", async () => {
    const print = vi.spyOn(window, "print").mockImplementation(() => {});
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "More" }));
    await userEvent.click(await screen.findByRole("option", { name: /Print/ }));
    await waitFor(() => expect(print).toHaveBeenCalledOnce());
    print.mockRestore();
  });

  it("keeps the first new label when a second one is tapped before the recipe reloaded", async () => {
    mocks.setRecipeLabels.mockResolvedValue(soup);
    loaded({ ...soup, labelIds: [] });
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "More" }));
    await userEvent.click(await screen.findByRole("button", { name: "To try" }));
    await userEvent.click(screen.getByRole("button", { name: "Quick" }));
    expect(mocks.setRecipeLabels).toHaveBeenLastCalledWith("r1", ["l1", "l2"]);
  });

  it("offers labels on someone else's recipe once it is saved", async () => {
    mocks.user = { id: "u2", units: "original" };
    loaded({ ...soup, visibility: "public", labelIds: [], saved: true });
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "More" }));
    expect(await screen.findByRole("button", { name: "To try" })).toBeTruthy();
  });

  describe("a household recipe of someone else in the household", () => {
    beforeEach(() => {
      mocks.user = { id: "u2", units: "original" };
      loaded({ ...soup, visibility: "household", labelIds: [] });
    });

    it("offers labels, an editable copy and no report, and names the household", async () => {
      mocks.copyRecipe.mockResolvedValue({ id: "copy1" });
      renderPage();
      expect(screen.getByText("Household")).toBeTruthy();
      await userEvent.click(screen.getByRole("button", { name: "More" }));
      expect(await screen.findByRole("button", { name: "To try" })).toBeTruthy();
      expect(screen.queryByRole("option", { name: "Report recipe" })).toBeNull();
      expect(screen.queryByRole("option", { name: /^Visibility/ })).toBeNull();
      expect(screen.queryByRole("option", { name: "Delete recipe" })).toBeNull();
      await userEvent.click(await screen.findByRole("option", { name: /Make a copy/ }));
      expect(mocks.copyRecipe).toHaveBeenCalledWith("r1");
    });

    it("has no save button, since only public recipes can be saved", () => {
      renderPage();
      expect(screen.queryByRole("button", { name: "Save to" })).toBeNull();
    });
  });

  it("offers no labels on someone else's recipe that is not saved, since only owners and savers may label it", async () => {
    mocks.user = { id: "u2", units: "original" };
    loaded({ ...soup, visibility: "public", labelIds: [] });
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "More" }));
    await screen.findByRole("dialog");
    expect(screen.queryByRole("group", { name: "My labels" })).toBeNull();
    expect(screen.queryByRole("button", { name: "To try" })).toBeNull();
  });

  it("opens the share links from the actions sheet of the owner", async () => {
    mocks.listRecipeShareLinks.mockResolvedValue([]);
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "More" }));
    await userEvent.click(await screen.findByRole("button", { name: "Share" }));
    expect(await screen.findByRole("button", { name: "Create link" })).toBeTruthy();
    expect(mocks.listRecipeShareLinks).toHaveBeenCalledWith("r1");
  });

  it("offers no share link for a recipe of someone else", async () => {
    loaded({ ...soup, owner: { id: "u2", username: "mia", displayName: "Mia" } });
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "More" }));
    await screen.findByRole("dialog");
    expect(screen.queryByRole("button", { name: "Share" })).toBeNull();
  });

  it("deletes after one confirm, without typing the title", async () => {
    mocks.deleteRecipe.mockResolvedValue(undefined);
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "More" }));
    await userEvent.click(await screen.findByRole("option", { name: "Delete recipe" }));
    const confirm = await screen.findByRole("button", { name: "Delete" });
    expect(screen.queryByLabelText(/to confirm/)).toBeNull();
    await userEvent.click(confirm);
    expect(mocks.deleteRecipe).toHaveBeenCalledWith("r1");
    expect(await screen.findByText("Recipe list")).toBeTruthy();
  });
});
