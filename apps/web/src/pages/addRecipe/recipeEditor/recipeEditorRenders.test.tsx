import type { ComponentProps } from "react";
import type { RecipeDraft } from "../../../models/recipe";
import { act, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getDefaultRecipe } from "../../../models/recipe";
import { makeCategory } from "../../../test/recipeFixtures";
import { renderWithProviders } from "../../../test/renderWithProviders";
import { RecipeEditor } from "./recipeEditor";

// Which rows rendered: every ingredient row renders its name field, every step row its timer chips
const renders = vi.hoisted(() => ({ ingredients: [] as string[], steps: [] as string[] }));

vi.mock("../../../contexts/authContext", () => ({
  useAuth: () => ({ user: { id: "u1", units: "original" }, userLoggedIn: true, isLoading: false, isAdmin: false }),
}));
vi.mock("../../../hooks/useCategories", () => ({ useCategories: () => categories }));
// The food list never arrives: the names stay plain text, which is all these tests need
vi.mock("../../../api/foods", () => ({ getFoodNames: () => new Promise(() => {}) }));
vi.mock("../ingredientsSection/foods/foodNameField", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../ingredientsSection/foods/foodNameField")>();
  return {
    ...actual,
    FoodNameField: (props: ComponentProps<typeof actual.FoodNameField>) => {
      renders.ingredients.push(props.ingredient.id);
      return <actual.FoodNameField {...props} />;
    },
  };
});
vi.mock("../stepsSection/stepTimerChips", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../stepsSection/stepTimerChips")>();
  return {
    ...actual,
    StepTimerChips: (props: ComponentProps<typeof actual.StepTimerChips>) => {
      renders.steps.push(props.step.id);
      return <actual.StepTimerChips {...props} />;
    },
  };
});

const categories = [makeCategory({ id: "c1", name: "Dinner" })];

const recipe: RecipeDraft = {
  ...getDefaultRecipe("en"),
  title: "Curry",
  ingredientCategories: [
    {
      name: "",
      ingredients: [
        { id: "i1", name: "Rice", amount: 200, unit: "g" },
        { id: "i2", name: "Onion", amount: 1, unit: "" },
        { id: "i3", name: "Milk", amount: 400, unit: "ml" },
      ],
    },
    { name: "Topping", ingredients: [{ id: "i4", name: "Cress", amount: 1, unit: "" }] },
  ],
  stepCategories: [
    {
      name: "",
      steps: [
        { id: "s1", text: "Cook the rice.", ingredientRefs: ["i1"] },
        { id: "s2", text: "Fry the onion.", ingredientRefs: ["i2"] },
        { id: "s3", text: "Add the milk.", ingredientRefs: ["i3"] },
      ],
    },
  ],
};

async function startEditor() {
  renderWithProviders(<RecipeEditor initialRecipe={recipe} />);
  await screen.findByRole("textbox", { name: "Step 3" });
  renders.ingredients = [];
  renders.steps = [];
}

/** Lets the debounced food match of the typed name run, so it is counted with the key presses */
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 350)));

describe("recipe editor renders", () => {
  beforeEach(startEditor);

  it("renders no ingredient or step row while the title is typed", async () => {
    await userEvent.type(screen.getByLabelText("Title"), " red");
    await settle();
    expect(renders.ingredients).toEqual([]);
    expect(renders.steps).toEqual([]);
  });

  it("renders only the ingredient row that is typed in", async () => {
    await userEvent.type(screen.getAllByRole("combobox", { name: "Ingredient" })[1], "s");
    await settle();
    expect(renders.ingredients.length).toBeGreaterThan(0);
    expect(new Set(renders.ingredients)).toEqual(new Set(["i2"]));
    // The steps show the linked names in their own small part; the rows themselves stay
    expect(renders.steps).toEqual([]);
  });

  it("renders only the step row that is typed in", async () => {
    await userEvent.type(screen.getByRole("textbox", { name: "Step 2" }), " Stir.");
    await settle();
    expect(renders.steps.length).toBeGreaterThan(0);
    expect(new Set(renders.steps)).toEqual(new Set(["s2"]));
    expect(renders.ingredients).toEqual([]);
  });

  it("still shows the step's linked ingredient under its new name", async () => {
    const name = screen.getAllByRole("combobox", { name: "Ingredient" })[1];
    await userEvent.clear(name);
    await userEvent.type(name, "Shallot");
    expect(screen.getByText("Shallot", { selector: "[data-slot=chip-label]" })).toBeTruthy();
    expect(screen.queryByText("Onion", { selector: "[data-slot=chip-label]" })).toBeNull();
  });

  it("adds a row with Enter in the last ingredient and keeps what each row typed", async () => {
    const names = () => screen.getAllByRole("combobox", { name: "Ingredient" }) as HTMLInputElement[];
    await userEvent.type(names()[2], "s{Enter}");
    await userEvent.type(names()[0], " flour");
    expect(names().map((field) => field.value)).toEqual(["Rice flour", "Onion", "Milks", "", "Cress"]);
  });
});
