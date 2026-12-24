import type { LinkedFood } from "@risu/shared/recipe";
import type { Recipe } from "../../../models/recipe";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { RecipePageContext } from "../../../contexts/recipePageContext";
import { resetFoodIndexCache } from "../../../hooks/useFoodIndex";
import { kitchenFoodList } from "../../../test/foodFixtures";
import { makeRecipe } from "../../../test/recipeFixtures";
import { renderWithProviders } from "../../../test/renderWithProviders";
import { IngredientList } from "../ingredientList/ingredientList";
import { HaveCard } from "./haveCard";
import { HaveProvider, useHaveState } from "./haveContext";

const mocks = vi.hoisted(() => ({
  user: { id: "u1" } as { id: string } | null,
  getFoodNames: vi.fn(),
  getStaples: vi.fn(),
  addRecipe: vi.fn(),
}));

vi.mock("../../../contexts/authContext", () => ({ useAuth: () => ({ user: mocks.user }) }));
vi.mock("../../../api/foods", () => ({ getFoodNames: mocks.getFoodNames }));
vi.mock("../../../api/cook", () => ({ getStaples: mocks.getStaples }));
vi.mock("../../../contexts/shoppingListContext", () => ({ useShoppingList: () => ({ addRecipe: mocks.addRecipe }) }));
vi.mock("../../../hooks/useUnitSystem", () => ({ useUnitSystem: () => "original" }));

const linked = (id: string): LinkedFood => ({ id, name: id, image: null, aisle: "other", chosen: false });

const recipe: Recipe = makeRecipe({
  id: "pie",
  ingredientCategories: [{
    name: "",
    ingredients: [
      { id: "i1", name: "Baby spinach", amount: 300, unit: "g" },
      { id: "i2", name: "Feta", amount: 200, unit: "g" },
      { id: "i3", name: "Filo pastry", amount: 250, unit: "g" },
      { id: "i4", name: "Butter", amount: 50, unit: "g" },
      { id: "i5", name: "Garlic", amount: 1, unit: "pinch" },
      { id: "i6", name: "Love", amount: 1, unit: "" },
      { id: "i7", name: "Egg", amount: 1, unit: "tsp" },
      { id: "i8", name: "Filo pastry for the top", amount: 100, unit: "g" },
    ],
  }],
  ingredientFoods: { i1: linked("baby-spinach"), i2: linked("feta"), i3: linked("filo-pastry"), i4: linked("butter"), i5: linked("garlic"), i7: linked("egg"), i8: linked("filo-pastry") },
});

const Card = () => {
  const state = useHaveState();
  return state && <HaveCard state={state} />;
};

const renderAt = (route: string) =>
  renderWithProviders(
    <RecipePageContext value={{ recipe, progress: { current: 0, done: [], amountMultiplier: 2 } as never }}>
      <HaveProvider>
        <Card />
        <IngredientList ingredients={recipe.ingredientCategories[0].ingredients} />
      </HaveProvider>
    </RecipePageContext>,
    { route }
  );

describe("the recipe opened from what I have", () => {
  beforeEach(() => {
    resetFoodIndexCache();
    vi.clearAllMocks();
    mocks.user = { id: "u1" };
    mocks.getFoodNames.mockResolvedValue(kitchenFoodList);
    mocks.getStaples.mockResolvedValue({ foodIds: ["salt", "butter"], household: false });
    mocks.addRecipe.mockResolvedValue(true);
  });

  it("counts what you have (a part of a food you have counts too) and names what is missing", async () => {
    renderAt("/recipe/pie?have=spinach,feta");
    expect(await screen.findByText("You have 3 of 4.")).toBeTruthy();
    expect(screen.getByText(/Filo pastry is missing\./)).toBeTruthy();
    expect(screen.getAllByRole("img", { name: "You have it" })).toHaveLength(2);
    expect(screen.getAllByRole("img", { name: "Always at home" })).toHaveLength(1);
    // "Missing" is read once per row: the chip next to it is hidden from screen readers
    expect(screen.getAllByText("Missing").filter((chip) => chip.closest("[aria-hidden=true]")).length).toBe(2);
    // A pinch of garlic and a line without a food keep their picture and count for nothing
    expect(within(screen.getByText("Garlic").closest(".list-row") as HTMLElement).queryByRole("img", { name: /Missing|You have it/ })).toBeNull();
  });

  it("counts the same lines whatever you have: a small measure of a food you have does not count", async () => {
    renderAt("/recipe/pie?have=spinach,feta,egg");
    expect(await screen.findByText("You have 3 of 4.")).toBeTruthy();
    expect(within(screen.getByText("Egg").closest(".list-row") as HTMLElement).queryByRole("img", { name: "You have it" })).toBeNull();
  });

  it("counts a food on two lines once, as the search does, and puts both lines on the shopping list, at the servings shown", async () => {
    renderAt("/recipe/pie?have=spinach,feta");
    expect(await screen.findByText("You have 3 of 4.")).toBeTruthy();
    expect(screen.getAllByRole("img", { name: "Missing" })).toHaveLength(2);
    await userEvent.click(await screen.findByRole("button", { name: "Add 1 missing to the shopping list" }));
    expect(mocks.addRecipe).toHaveBeenCalledWith("pie", 2, ["i3", "i8"]);
  });

  it("says when the foods always at home could not be loaded, and tries again", async () => {
    mocks.getStaples.mockRejectedValueOnce(new Error("offline"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    renderAt("/recipe/pie?have=spinach,feta");
    expect(await screen.findByText("What you have of this recipe could not be worked out.")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("You have 3 of 4.")).toBeTruthy();
  });

  it("shows nothing more without the foods in the URL, and loads nothing for it", async () => {
    renderAt("/recipe/pie");
    expect(screen.getByText("Filo pastry")).toBeTruthy();
    expect(screen.queryByRole("img", { name: "Missing" })).toBeNull();
    await waitFor(() => expect(mocks.getStaples).not.toHaveBeenCalled());
    expect(mocks.getFoodNames).not.toHaveBeenCalled();
  });

  it("shows nothing for a visitor", () => {
    mocks.user = null;
    renderAt("/recipe/pie?have=spinach");
    expect(screen.queryByText(/You have/)).toBeNull();
    expect(mocks.getStaples).not.toHaveBeenCalled();
  });
});
