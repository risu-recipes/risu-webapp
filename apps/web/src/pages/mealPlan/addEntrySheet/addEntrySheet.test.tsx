import type { MealPlanMatch, MealPlanSuggestion } from "@risu/shared/mealPlan";
import { theMealDbKey } from "@risu/shared/source";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetFoodIndexCache } from "@/hooks/useFoodIndex";
import { makeCommunitySummary } from "@/test/communityFixtures";
import { kitchenFoodList } from "@/test/foodFixtures";
import { makeOverview } from "@/test/recipeFixtures";
import { renderWithProviders } from "@/test/renderWithProviders";
import { AddEntrySheet } from "./addEntrySheet";

const mocks = vi.hoisted(() => ({ getMatches: vi.fn(), getSuggestions: vi.fn(), getFoodNames: vi.fn(), listDiscover: vi.fn(), libraryRetry: vi.fn(), libraryFails: false }));

vi.mock("@/hooks/useLibrary", () => ({
  useLibrary: () => ({
    recipes: mocks.libraryFails ? [] : [makeOverview({ id: "r1", title: "Soup" }), makeOverview({ id: "r2", title: "Spinach pie" }), makeOverview({ id: "r3", title: "Feta salad" })],
    stubs: [],
    isLoading: false,
    isError: mocks.libraryFails,
    retry: mocks.libraryRetry,
  }),
}));
vi.mock("@/api/mealPlan", () => ({ getMatches: mocks.getMatches, getSuggestions: mocks.getSuggestions }));
vi.mock("@/api/discover", () => ({ listDiscover: mocks.listDiscover }));
vi.mock("@/api/foods", () => ({ getFoodNames: mocks.getFoodNames }));
vi.mock("@/api/categories", () => ({ listCategories: () => Promise.resolve([]) }));

const suggestion = (id: string, title: string, rest: Omit<MealPlanSuggestion, "recipe">): MealPlanSuggestion => ({ recipe: makeOverview({ id, title }), ...rest });

const match = (id: string, title: string, useUp: MealPlanMatch["useUp"] = null): MealPlanMatch => ({ recipe: makeOverview({ id, title }), useUp });

const renderSheet = (props: { suggestsUseUp?: boolean; onPlace?: () => Promise<boolean> } = {}) =>
  renderWithProviders(
    <AddEntrySheet
      place={{ date: "2026-12-25", slotId: "s1" }}
      slot={{ id: "s1", name: "Dinner", key: "dinner", position: 0 }}
      isShared={false}
      suggestsUseUp={props.suggestsUseUp ?? true}
      isSwap={false}
      isPending={false}
      onPlace={props.onPlace ?? (() => Promise.resolve(true))}
      onClose={vi.fn()}
    />
  );

describe("the add sheet's recipe picker", () => {
  beforeEach(() => {
    resetFoodIndexCache();
    vi.clearAllMocks();
    mocks.libraryFails = false;
    mocks.getFoodNames.mockResolvedValue(kitchenFoodList);
    mocks.getSuggestions.mockResolvedValue({ suggestions: [] });
    mocks.getMatches.mockResolvedValue({ matches: [], total: 0 });
    mocks.listDiscover.mockResolvedValue({ items: [] });
  });

  it("shows the recipes that fit the slot's rules first, with what they use up or their time", async () => {
    const shared = { shared: ["spinach"], days: ["2026-12-24"], toBuy: 2 };
    mocks.getMatches.mockResolvedValue({ matches: [match("r2", "Spinach pie", shared), match("r1", "Soup")], total: 2 });
    mocks.getSuggestions.mockResolvedValue({ suggestions: [suggestion("r2", "Spinach pie", shared), suggestion("r3", "Feta salad", { shared: ["feta"], days: ["2026-12-24"], toBuy: 0 })] });
    const onPlace = vi.fn(() => Promise.resolve(true));
    renderSheet({ onPlace });
    const fits = await screen.findByRole("list", { name: "Fits your rules" });
    expect(mocks.getMatches).toHaveBeenCalledWith({ date: "2026-12-25", slotId: "s1", limit: 5 });
    const [pie, soup] = within(fits).getAllByRole("button");
    await waitFor(() => expect(pie.textContent).toContain("Shares spinach with Thu"));
    expect(soup.textContent).toContain("Soup");
    expect(soup.textContent).not.toContain("Shares");
    // Not twice: the pie is above already
    expect(within(screen.getByRole("list", { name: "Uses what you're buying" })).getAllByRole("button").map((row) => row.textContent)).toEqual([expect.stringContaining("Feta salad")]);
    expect(screen.getAllByRole("heading", { level: 3 }).map((heading) => heading.textContent)).toEqual(["Fits your rules", "Uses what you're buying", "All recipes"]);
    expect(screen.queryByRole("button", { name: /Show all/ })).toBeNull();
    await userEvent.click(soup);
    expect(onPlace).toHaveBeenCalledWith({ recipeId: "r1" });
  });

  it("offers to try again when the recipes could not be loaded, instead of saying that none match", async () => {
    mocks.libraryFails = true;
    renderSheet();
    await userEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(mocks.libraryRetry).toHaveBeenCalled();
    expect(screen.queryByText("No recipe matches.")).toBeNull();
  });

  it("loads all recipes that fit on request and goes on at the first new one; hidden while searching", async () => {
    const fitting = Array.from({ length: 7 }, (_, index) => match(`m${index}`, `Match ${index}`));
    mocks.getMatches.mockImplementation(({ limit }: { limit?: number }) => Promise.resolve({ matches: fitting.slice(0, limit), total: 7 }));
    renderSheet();
    const list = () => screen.queryByRole("list", { name: "Fits your rules" });
    await waitFor(() => expect(within(list()!).getAllByRole("button")).toHaveLength(5));
    await userEvent.click(screen.getByRole("button", { name: "Show all 7" }));
    await waitFor(() => expect(within(list()!).getAllByRole("button")).toHaveLength(7));
    expect(mocks.getMatches).toHaveBeenLastCalledWith({ date: "2026-12-25", slotId: "s1", limit: 500 });
    expect(document.activeElement).toBe(within(list()!).getByRole("button", { name: /Match 5/ }));
    expect(screen.queryByRole("button", { name: "Show all 7" })).toBeNull();
    // Coming back from the other tab, the whole list is there and the focus stays on the tab
    await userEvent.click(screen.getByRole("radio", { name: "Own text" }));
    await userEvent.click(screen.getByRole("radio", { name: "Recipe" }));
    expect(within(list()!).getAllByRole("button")).toHaveLength(7);
    expect(document.activeElement).toBe(screen.getByRole("radio", { name: "Recipe" }));
    const search = screen.getByRole("searchbox", { name: "Search recipes" });
    await userEvent.type(search, "nothing like it");
    expect(list()).toBeNull();
    expect(await screen.findByText("No recipe matches.")).toBeTruthy();
    await userEvent.clear(search);
    expect(within(list()!).getAllByRole("button")).toHaveLength(7);
  });

  it("shows all recipes when neither group can be loaded", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.getMatches.mockRejectedValue(new Error("down"));
    mocks.getSuggestions.mockRejectedValue(new Error("down"));
    renderSheet();
    expect(await screen.findByRole("button", { name: /Spinach pie/ })).toBeTruthy();
    expect(screen.queryByRole("heading", { level: 3 })).toBeNull();
  });

  it("does not focus the search field, so the phone keyboard stays closed until it is tapped", async () => {
    renderSheet();
    const search = await screen.findByRole("searchbox", { name: "Search recipes" });
    expect(document.activeElement).not.toBe(search);
  });

  it("puts the recipes that use up what the days before buy first, with what they share and what is left to buy", async () => {
    mocks.getSuggestions.mockResolvedValue({
      suggestions: [
        suggestion("r2", "Spinach pie", { shared: ["spinach", "feta"], days: ["2026-12-24"], toBuy: 1 }),
        // Not in the viewer's library (another member saved it): the answer carries it
        suggestion("r9", "Leek pie", { shared: ["feta"], days: ["2026-12-23", "2026-12-24"], toBuy: 2 }),
      ],
    });
    const onPlace = vi.fn(() => Promise.resolve(true));
    renderSheet({ onPlace });
    const list = await screen.findByRole("list", { name: "Uses what you're buying" });
    expect(mocks.getSuggestions).toHaveBeenCalledWith("2026-12-25");
    const pie = within(list).getByRole("button", { name: /Spinach pie/ });
    await waitFor(() => expect(pie.textContent).toContain("Shares spinach and feta with Thu"));
    expect(pie.textContent).toContain("+1 to buy");
    expect(within(list).getByRole("button", { name: /Leek pie/ }).textContent).toContain("with Wed and Thu");
    expect(screen.getByText("All recipes")).toBeTruthy();
    await userEvent.click(pie);
    expect(onPlace).toHaveBeenCalledWith({ recipeId: "r2" });
  });

  it("shows placeholders until both groups are there, so the list does not jump, and searches meanwhile", async () => {
    let answer!: (value: { suggestions: MealPlanSuggestion[] }) => void;
    mocks.getSuggestions.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    renderSheet();
    expect(await screen.findByRole("status", { name: "Loading" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Soup/ })).toBeNull();
    const search = screen.getByRole("searchbox", { name: "Search recipes" });
    await userEvent.type(search, "sou");
    expect(screen.getByRole("button", { name: /Soup/ })).toBeTruthy();
    await userEvent.clear(search);
    answer({ suggestions: [suggestion("r2", "Spinach pie", { shared: ["spinach"], days: ["2026-12-24"], toBuy: 0 })] });
    expect(await screen.findByRole("list", { name: "Uses what you're buying" })).toBeTruthy();
    expect(screen.queryByRole("status", { name: "Loading" })).toBeNull();
  });

  it("explains the suggestions on request, hides them while searching and shows them again without loading", async () => {
    mocks.getSuggestions.mockResolvedValue({ suggestions: [suggestion("r2", "Spinach pie", { shared: ["spinach"], days: ["2026-12-24"], toBuy: 0 })] });
    renderSheet();
    await userEvent.click(await screen.findByRole("button", { name: "How suggestions work" }));
    expect(screen.getByText(/so less goes to waste/)).toBeTruthy();
    const search = screen.getByRole("searchbox", { name: "Search recipes" });
    await userEvent.type(search, "Soup");
    expect(screen.queryByRole("list", { name: "Uses what you're buying" })).toBeNull();
    await userEvent.clear(search);
    expect(screen.getByRole("list", { name: "Uses what you're buying" })).toBeTruthy();
    // The text tab and back do not load them again either
    await userEvent.click(screen.getByRole("radio", { name: "Own text" }));
    await userEvent.click(screen.getByRole("radio", { name: "Recipe" }));
    expect(await screen.findByRole("list", { name: "Uses what you're buying" })).toBeTruthy();
    expect(mocks.getSuggestions).toHaveBeenCalledTimes(1);
  });

  it("shows no section when nothing shares ingredients", async () => {
    renderSheet();
    await waitFor(() => expect(mocks.getSuggestions).toHaveBeenCalled());
    expect(await screen.findByRole("button", { name: /Soup/ })).toBeTruthy();
    expect(screen.queryByText("Uses what you're buying")).toBeNull();
    expect(screen.queryByText("All recipes")).toBeNull();
  });

  it("asks for no suggestions while the plan does not use up ingredients", async () => {
    renderSheet({ suggestsUseUp: false });
    expect(await screen.findByRole("button", { name: /Spinach pie/ })).toBeTruthy();
    expect(mocks.getSuggestions).not.toHaveBeenCalled();
    expect(screen.queryByText("Uses what you're buying")).toBeNull();
  });

  it("says where an idea from Discover is from, and plans it with its server", async () => {
    mocks.getMatches.mockResolvedValue({ matches: [{ recipe: makeCommunitySummary({ id: "r1", title: "Paella", prepTime: 0, cookingTime: 0, server: { key: theMealDbKey, name: "TheMealDB" } }), useUp: { shared: ["spinach"], days: ["2026-12-24"], toBuy: 6 } }, match("r1", "Soup")], total: 2 });
    const onPlace = vi.fn(() => Promise.resolve(true));
    renderSheet({ onPlace });
    const paella = await screen.findByRole("button", { name: /Paella/ });
    expect(paella.textContent).toBe("PaellaTheMealDB+6 to buy");
    await userEvent.click(paella);
    expect(onPlace).toHaveBeenCalledWith({ recipeId: "r1", serverKey: theMealDbKey });
  });

  it("finds recipes of Discover below the viewer's own, each once", async () => {
    mocks.listDiscover.mockResolvedValue({ items: [makeOverview({ id: "r1", title: "Soup" }), makeOverview({ id: "r8", title: "Soup of the day" }), makeCommunitySummary({ id: "r1", title: "Miso soup" })] });
    renderSheet();
    await userEvent.type(await screen.findByRole("searchbox", { name: "Search recipes" }), "soup");
    const found = within(await screen.findByRole("list", { name: "From Discover" }));
    expect(mocks.listDiscover).toHaveBeenCalledExactlyOnceWith({ q: "soup", from: "everywhere", pageSize: 20 });
    expect(found.getAllByRole("button").map((row) => row.textContent)).toEqual([expect.stringContaining("Soup of the day"), expect.stringContaining("Miso soup")]);
    expect(within(screen.getByRole("list", { name: "Recipes" })).getAllByRole("button")).toHaveLength(1);
  });

  it("goes on with the viewer's own recipes when Discover does not answer", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.listDiscover.mockRejectedValue(new Error("down"));
    renderSheet();
    await userEvent.type(await screen.findByRole("searchbox", { name: "Search recipes" }), "nothing");
    expect(await screen.findByText("No recipe matches.")).toBeTruthy();
  });
});
