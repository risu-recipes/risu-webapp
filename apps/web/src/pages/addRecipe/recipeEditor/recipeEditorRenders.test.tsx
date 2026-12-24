import type { ComponentProps } from "react";
import type { RecipeDraft } from "../../../models/recipe";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getDefaultRecipe } from "../../../models/recipe";
import { makeCategory } from "../../../test/recipeFixtures";
import { renderWithProviders } from "../../../test/renderWithProviders";
import { RecipeEditor } from "./recipeEditor";

// Which rows rendered: every ingredient row formats its amount, every step row renders its timer chips
const renders = vi.hoisted(() => ({ amounts: [] as number[], steps: [] as string[] }));

vi.mock("../../../contexts/authContext", () => ({
  useAuth: () => ({ user: { id: "u1", units: "original" }, userLoggedIn: true, isLoading: false, isAdmin: false }),
}));
vi.mock("../../../hooks/useCategories", () => ({ useCategories: () => categories }));
// The food list never arrives: the names stay plain text, which is all these tests need
vi.mock("../../../api/foods", () => ({ getFoodNames: () => new Promise(() => {}) }));
vi.mock("../../../utils/numberUtils", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../../utils/numberUtils")>();
  return {
    ...actual,
    formatNumber: (amount: number) => {
      renders.amounts.push(amount);
      return actual.formatNumber(amount);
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
        { id: "i2", name: "Onion", amount: 2, unit: "" },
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
  renders.amounts = [];
  renders.steps = [];
}

async function openSheet(name: string) {
  await userEvent.click(screen.getByRole("button", { name: new RegExp(`\\d ?\\w* ?${name}$`) }));
  return within(await screen.findByRole("dialog", { name: "Edit ingredient" }));
}

/** Lets the debounced food match of the typed name run, so it is counted with the key presses */
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 350)));

describe("recipe editor renders", () => {
  beforeEach(startEditor);

  it("renders no ingredient or step row while the title is typed", async () => {
    await userEvent.type(screen.getByLabelText("Title"), " red");
    await settle();
    expect(renders.amounts).toEqual([]);
    expect(renders.steps).toEqual([]);
  });

  it("renders no row while the next ingredient is typed, and only the changed one after its sheet", async () => {
    await userEvent.click(screen.getAllByRole("button", { name: "Add ingredient" })[0]!);
    renders.amounts = [];
    await userEvent.type(screen.getByRole("combobox", { name: "Ingredient" }), "Salt");
    await settle();
    expect(renders.amounts).toEqual([]);
    // The steps show the linked names in their own small part; the rows themselves stay
    expect(renders.steps).toEqual([]);

    const sheet = await openSheet("Onion");
    renders.amounts = [];
    await userEvent.type(sheet.getByRole("combobox", { name: "Name" }), "s");
    await userEvent.type(sheet.getByRole("textbox", { name: "Note (optional)" }), "diced");
    expect(renders.amounts).toEqual([]);
    await userEvent.click(sheet.getByRole("button", { name: "Save" }));
    await settle();
    expect(new Set(renders.amounts)).toEqual(new Set([2]));
    expect(renders.steps).toEqual([]);
  });

  it("renders only the step row that is typed in", async () => {
    await userEvent.type(screen.getByRole("textbox", { name: "Step 2" }), " Stir.");
    await settle();
    expect(renders.steps.length).toBeGreaterThan(0);
    expect(new Set(renders.steps)).toEqual(new Set(["s2"]));
    expect(renders.amounts).toEqual([]);
  });

  it("still shows the step's linked ingredient under its new name", async () => {
    const sheet = await openSheet("Onion");
    const name = sheet.getByRole("combobox", { name: "Name" });
    await userEvent.clear(name);
    await userEvent.type(name, "Shallot");
    await userEvent.click(sheet.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByRole("button", { name: "Linked ingredient Shallot, change" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Linked ingredient Onion, change" })).toBeNull();
  });
});
