import type { PlannedRecipeView } from "@risu/shared/mealPlan";
import { theMealDbKey } from "@risu/shared/source";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "@/api/client";
import { makeCommunityRecipe } from "@/test/communityFixtures";
import { renderWithProviders } from "@/test/renderWithProviders";
import { PlannedCook } from "./plannedCook";
import { PlannedRecipe } from "./plannedRecipe";

const mocks = vi.hoisted(() => ({ getPlannedRecipe: vi.fn(), copyPlannedRecipe: vi.fn(), logCookedElsewhere: vi.fn() }));

vi.mock("@/api/mealPlan", () => mocks);
vi.mock("@/api/cooked", () => mocks);
vi.mock("@/contexts/authContext", () => ({ useAuth: () => ({ user: { id: "u1" }, isLoading: false }) }));
vi.mock("@/hooks/useUnitSystem", () => ({ useUnitSystem: () => "original" }));
vi.mock("@/hooks/useCategories", () => {
  const categories: never[] = [];
  return { useCategories: () => categories };
});

const planned = (patch: Partial<PlannedRecipeView> = {}): PlannedRecipeView => ({ ...makeCommunityRecipe({ server: { key: theMealDbKey, name: "TheMealDB" } }), isInDiscover: true, ...patch });
const renderPage = () => renderWithProviders(<PlannedRecipe />, { route: "/meal-plan/recipe/copy1", path: "/meal-plan/recipe/:id", otherRoutes: { "/meal-plan/recipe/:id/cook": "Cook page", "/recipe/mine": "My copy" } });
const keptHint = /Your plan keeps it/;

describe("a recipe from elsewhere in the plan", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.getPlannedRecipe.mockResolvedValue(planned());
    mocks.copyPlannedRecipe.mockResolvedValue({ id: "mine" });
  });

  it("is read from the plan and cooked there", async () => {
    renderPage();
    expect(await screen.findByRole("heading", { name: "Miso ramen" })).toBeTruthy();
    expect(mocks.getPlannedRecipe).toHaveBeenCalledWith("copy1");
    expect(screen.queryByText(keptHint)).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Start cooking" }));
    expect(await screen.findByText("Cook page")).toBeTruthy();
  });

  it("says when Discover no longer has it, until a copy is saved", async () => {
    mocks.getPlannedRecipe.mockResolvedValue(planned({ isInDiscover: false }));
    renderPage();
    expect(await screen.findByText(keptHint)).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Save a copy of Miso ramen" }));
    expect(mocks.copyPlannedRecipe).toHaveBeenCalledExactlyOnceWith("copy1");
    expect(await screen.findByRole("button", { name: "Open your copy of Miso ramen" })).toBeTruthy();
    expect(screen.queryByText(keptHint)).toBeNull();
  });

  it.each([
    ["on a server that still has it", planned({ server: { key: "mias-key", name: "Mia's kitchen" } }), true],
    ["on a server that is gone", planned({ server: { key: "mias-key", name: "Mia's kitchen" }, isInDiscover: false }), false],
    ["of a source", planned(), false],
  ])("can be reported only where somebody gets the report: %s", async (_, recipe, canReport) => {
    mocks.getPlannedRecipe.mockResolvedValue(recipe);
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "More" }));
    await screen.findByRole("option", { name: /Save a copy/ });
    expect(screen.queryByRole("option", { name: "Report recipe" }) !== null).toBe(canReport);
  });

  it("leads back to the plan when no meal uses it any more", async () => {
    mocks.getPlannedRecipe.mockRejectedValue(new ApiRequestError(404, "not_found", "x"));
    renderPage();
    expect(await screen.findByRole("heading", { name: "This recipe is not in your plan any more" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Open meal plan" }).getAttribute("href")).toBe("/meal-plan");
  });

  it("is logged as cooked with its server, by its id there", async () => {
    mocks.logCookedElsewhere.mockResolvedValue({ id: "c1" });
    renderWithProviders(<PlannedCook />, { route: "/meal-plan/recipe/copy1/cook", path: "/meal-plan/recipe/:id/cook", otherRoutes: { "/meal-plan/recipe/:id": "Recipe page" } });
    await screen.findByRole("heading", { name: "Miso ramen" });
    for (let next = screen.queryByRole("button", { name: /^(Next step|Finish)$/ }); next; next = screen.queryByRole("button", { name: /^(Next step|Finish)$/ })) await userEvent.click(next);
    await userEvent.click(screen.getByRole("button", { name: "Cooked it" }));
    expect(mocks.logCookedElsewhere).toHaveBeenCalledExactlyOnceWith({ serverKey: theMealDbKey, recipeId: "m1" });
    expect(await screen.findByText("Recipe page")).toBeTruthy();
  });
});
