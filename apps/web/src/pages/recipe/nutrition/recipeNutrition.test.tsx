import type { RecipeNutrition as Nutrition } from "@risu/shared/recipe";
import type { PublicUser } from "@risu/shared/user";
import type { Recipe } from "../../../models/recipe";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { RecipePageContext } from "../../../contexts/recipePageContext";
import { i18n } from "../../../i18n/i18n";
import { makeRecipe } from "../../../test/recipeFixtures";
import { RecipeNutrition } from "./recipeNutrition";

const mocks = vi.hoisted(() => ({ user: null as Partial<PublicUser> | null }));
vi.mock("../../../contexts/authContext", () => ({ useAuth: () => ({ user: mocks.user }) }));

const estimate = (patch: Partial<Nutrition> = {}): Nutrition => ({
  per: "serving",
  values: { kcal: 520, protein: 28, fat: 26, saturatedFat: 8, carbs: 43, sugar: 5, fibre: 2, salt: 1.5 },
  counted: 9,
  total: 11,
  ...patch,
});

function renderCard(patch: Partial<Recipe>) {
  return render(
    <RecipePageContext value={{ recipe: makeRecipe(patch), progress: { current: 0, done: [], amountMultiplier: 1 } as never }}>
      <RecipeNutrition />
    </RecipePageContext>
  );
}

describe("the nutrition card", () => {
  beforeEach(() => {
    mocks.user = { id: "u1", showNutrition: true };
  });

  it("shows the calories, the nutrients in grams and what the estimate is based on", () => {
    renderCard({ nutrition: estimate() });
    expect(screen.getByRole("heading", { name: "Nutrition per serving" })).toBeTruthy();
    expect(screen.getByText("About 520 kcal")).toBeTruthy();
    for (const [name, value] of [["Protein", "28 g"], ["Carbs", "43 g"], ["Fat", "26 g"], ["Fibre", "2 g"], ["Salt", "1.5 g"]]) {
      expect(screen.getByText(name).nextElementSibling?.textContent).toBe(value);
    }
    expect(screen.getByText("Estimate based on 9 of 11 ingredients")).toBeTruthy();
  });

  it("says what the values are for when the recipe does not make servings", () => {
    const { unmount } = renderCard({ nutrition: estimate({ per: "unit" }), amountsTo: { amount: 12, unit: "cookies" } });
    expect(screen.getByRole("heading", { name: "Nutrition for 1 of 12 cookies" })).toBeTruthy();
    unmount();
    const one = renderCard({ nutrition: estimate({ per: "unit" }), amountsTo: { amount: 1, unit: "loaf" } });
    expect(screen.getByRole("heading", { name: "Nutrition per loaf" })).toBeTruthy();
    one.unmount();
    renderCard({ nutrition: estimate({ per: "recipe" }), amountsTo: { amount: 0, unit: "" } });
    expect(screen.getByRole("heading", { name: "Nutrition for the whole recipe" })).toBeTruthy();
  });

  it("keeps German labels short on screen and gives screen readers the full word", async () => {
    await i18n.changeLanguage("de");
    try {
      renderCard({ nutrition: estimate() });
      const carbs = screen.getByText("Kohlenh.").closest("dt")!;
      expect(carbs.getAttribute("title")).toBe("Kohlenhydrate");
      expect(carbs.textContent).toContain("Kohlenhydrate");
      expect(carbs.nextElementSibling?.textContent).toBe("43 g");
      expect(screen.getByText("Ballastst.").closest("dt")!.getAttribute("title")).toBe("Ballaststoffe");
      expect(screen.getByText("Eiweiß").closest("dt")!.hasAttribute("title")).toBe(false);
    } finally {
      await i18n.changeLanguage("en");
    }
  });

  it("is not shown without an estimate", () => {
    const { container } = renderCard({ nutrition: null });
    expect(container.textContent).toBe("");
  });

  it("is not shown to someone who turned it off, and is shown to visitors", () => {
    mocks.user = { id: "u1", showNutrition: false };
    const { container, unmount } = renderCard({ nutrition: estimate() });
    expect(container.textContent).toBe("");
    unmount();
    mocks.user = null;
    renderCard({ nutrition: estimate() });
    expect(screen.getByText("About 520 kcal")).toBeTruthy();
  });

  it("explains the numbers behind the info button", async () => {
    renderCard({ nutrition: estimate() });
    await userEvent.click(screen.getByRole("button", { name: "About these numbers" }));
    const dialog = await screen.findByRole("dialog");
    expect(dialog.textContent).toContain("USDA FoodData Central");
    expect(dialog.textContent).toContain("Ingredients without a food or without a known weight are left out.");
    expect(dialog.textContent).toContain("You can hide nutrition in the settings.");
  });
});
