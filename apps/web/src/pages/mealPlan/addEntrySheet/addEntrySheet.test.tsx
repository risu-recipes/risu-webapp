import type { MealPlanSuggestion } from "@risu/shared/mealPlan";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetFoodIndexCache } from "../../../hooks/useFoodIndex";
import { kitchenFoodList } from "../../../test/foodFixtures";
import { makeOverview } from "../../../test/recipeFixtures";
import { renderWithProviders } from "../../../test/renderWithProviders";
import { AddEntrySheet } from "./addEntrySheet";

const mocks = vi.hoisted(() => ({ getSuggestions: vi.fn(), getFoodNames: vi.fn() }));

vi.mock("../../../hooks/useLibrary", () => ({
  useLibrary: () => ({
    recipes: [makeOverview({ id: "r1", title: "Soup" }), makeOverview({ id: "r2", title: "Spinach pie" }), makeOverview({ id: "r3", title: "Feta salad" })],
    stubs: [],
    isLoading: false,
    isError: false,
    retry: vi.fn(),
  }),
}));
vi.mock("../../../api/mealPlan", () => ({ getSuggestions: mocks.getSuggestions }));
vi.mock("../../../api/foods", () => ({ getFoodNames: mocks.getFoodNames }));
vi.mock("../../../api/categories", () => ({ listCategories: () => Promise.resolve([]) }));

const suggestion = (id: string, title: string, rest: Omit<MealPlanSuggestion, "recipe">): MealPlanSuggestion => ({ recipe: makeOverview({ id, title }), ...rest });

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
    mocks.getFoodNames.mockResolvedValue(kitchenFoodList);
    mocks.getSuggestions.mockResolvedValue({ suggestions: [] });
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

  it("holds the place of the suggestions while they load, so the list does not jump", async () => {
    let answer!: (value: { suggestions: MealPlanSuggestion[] }) => void;
    mocks.getSuggestions.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const { container } = renderSheet();
    await waitFor(() => expect(container.ownerDocument.querySelector(".use-up-loading")).not.toBeNull());
    answer({ suggestions: [suggestion("r2", "Spinach pie", { shared: ["spinach"], days: ["2026-12-24"], toBuy: 0 })] });
    expect(await screen.findByRole("list", { name: "Uses what you're buying" })).toBeTruthy();
    expect(container.ownerDocument.querySelector(".use-up-loading")).toBeNull();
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
    await waitFor(() => expect(document.querySelector(".use-up-loading")).toBeNull());
    expect(screen.queryByText("Uses what you're buying")).toBeNull();
    expect(screen.queryByText("All recipes")).toBeNull();
  });

  it("asks for no suggestions while the plan does not use up ingredients", async () => {
    renderSheet({ suggestsUseUp: false });
    expect(await screen.findByRole("button", { name: /Spinach pie/ })).toBeTruthy();
    expect(mocks.getSuggestions).not.toHaveBeenCalled();
    expect(document.querySelector(".use-up-loading")).toBeNull();
    expect(screen.queryByText("Uses what you're buying")).toBeNull();
  });
});
