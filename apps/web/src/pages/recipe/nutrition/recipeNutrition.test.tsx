import type { NutritionProfile } from "@risu/shared/nutrition/profile";
import type { RecipeNutrition as Nutrition } from "@risu/shared/recipe";
import type { PublicUser } from "@risu/shared/user";
import type { Recipe } from "../../../models/recipe";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RecipePageContext } from "../../../contexts/recipePageContext";
import { resetNutritionProfileCache } from "../../../hooks/useNutritionProfile";
import { i18n } from "../../../i18n/i18n";
import { makeCategory, makeRecipe } from "../../../test/recipeFixtures";
import { renderWithProviders } from "../../../test/renderWithProviders";
import { RecipeNutrition } from "./recipeNutrition";

const mocks = vi.hoisted(() => ({
  user: null as Partial<PublicUser> | null,
  getNutritionProfile: vi.fn(),
}));
vi.mock("../../../contexts/authContext", () => ({ useAuth: () => ({ user: mocks.user }) }));
vi.mock("../../../api/nutritionProfile", () => ({ getNutritionProfile: mocks.getNutritionProfile }));

const estimate = (patch: Partial<Nutrition> = {}): Nutrition => ({
  per: "serving",
  values: { kcal: 520, protein: 28, fat: 26, saturatedFat: 8, carbs: 43, sugar: 5, fibre: 2, salt: 1.5 },
  counted: 9,
  total: 11,
  ...patch,
});

/** Born 1992, 180 cm, 78 kg, lightly active: about 2,390 kcal a day */
const profile: NutritionProfile = { formula: "male", birthYear: 1992, heightCm: 180, weightKg: 78, activity: "light", goal: "keep", ownKcal: null, updatedAt: "2026-12-22T10:00:00.000Z" };

const dinner = [makeCategory({ id: "c1", name: "Dinner" })];

function renderCard(patch: Partial<Recipe>) {
  return renderWithProviders(
    <RecipePageContext value={{ recipe: makeRecipe(patch), progress: { current: 0, done: [], amountMultiplier: 1 } as never }}>
      <RecipeNutrition />
    </RecipePageContext>,
    { otherRoutes: { "/settings/nutrition": "Daily needs page" } }
  );
}

const toggle = () => screen.getByRole("button", { name: /Nutrition|Nährwerte/ });

describe("the nutrition card", () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-22T12:00:00Z"));
    resetNutritionProfileCache();
    mocks.user = { id: "u1", showNutrition: true, units: "metric" };
    mocks.getNutritionProfile.mockReset().mockResolvedValue(null);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("starts compact: the calories against a 2,000 kcal day and what stands out", async () => {
    mocks.user = null;
    renderCard({ nutrition: estimate() });
    expect(screen.getByRole("heading", { name: "Nutrition per serving" })).toBeTruthy();
    expect(toggle().getAttribute("aria-expanded")).toBe("false");
    expect(toggle().textContent).toContain("Details");
    expect(screen.getByText("About 520 kcal")).toBeTruthy();
    expect(screen.getByText("26% of a 2,000 kcal day")).toBeTruthy();
    expect(screen.getByRole("meter", { name: "26% of a 2,000 kcal day" })).toBeTruthy();
    expect(screen.getByText("High protein")).toBeTruthy();
    expect(screen.getByText("High saturated fat")).toBeTruthy();
    expect(screen.queryByText("High salt")).toBeNull();
    expect(screen.queryByText(/For you:/)).toBeNull();
    expect(screen.queryByRole("list", { name: "What stands out" })).toBeNull();
    expect(mocks.getNutritionProfile).not.toHaveBeenCalled();
  });

  it("opens to a row per nutrient with its share of the day, and closes again", async () => {
    mocks.user = null;
    renderCard({ nutrition: estimate() });
    await userEvent.click(toggle());
    expect(toggle().getAttribute("aria-expanded")).toBe("true");
    expect(toggle().textContent).toContain("Less");
    const protein = screen.getByText("Protein", { selector: ".nutrient-row__full" }).closest(".nutrient-row")!;
    expect(protein.textContent).toContain("28 g");
    expect(protein.textContent).toContain("56%");
    expect(screen.getByRole("meter", { name: "Protein: 56% of the day" })).toBeTruthy();
    expect(within(screen.getByRole("list", { name: "What stands out" })).getAllByRole("listitem").map((item) => item.textContent)).toEqual(["High protein", "High saturated fat", "High fat"]);
    expect(screen.getByText("Estimate from 9 of 11 ingredients.")).toBeTruthy();
    expect(screen.queryByText("Make it about you")).toBeNull();
    expect(screen.queryByRole("link", { name: "Edit daily needs" })).toBeNull();
    await userEvent.click(toggle());
    expect(toggle().getAttribute("aria-expanded")).toBe("false");
  });

  it("compares with the person's own day and suggests servings for the recipe's meal", async () => {
    mocks.getNutritionProfile.mockResolvedValue(profile);
    renderCard({ nutrition: estimate(), categories: dinner });
    expect(await screen.findByText("22% of your day")).toBeTruthy();
    expect(screen.getByText("For you: 1½ servings")).toBeTruthy();
    expect(screen.getByRole("meter", { name: "22% of your 2,390 kcal day; a dinner for you is about 35%" })).toBeTruthy();
    await userEvent.click(toggle());
    expect(screen.getByText("For you: 1½ servings")).toBeTruthy();
    expect(screen.getByText("For dinner, about 780 kcal, 33% of your day")).toBeTruthy();
    expect(screen.getByText("Dinner for you")).toBeTruthy();
    expect(screen.getByText("Share of your day")).toBeTruthy();
    await userEvent.click(screen.getByRole("link", { name: "Edit daily needs" }));
    expect(await screen.findByText("Daily needs page")).toBeTruthy();
  });

  it("takes a recipe without a meal category as a main meal, and a snack as a snack", async () => {
    mocks.getNutritionProfile.mockResolvedValue(profile);
    const main = renderCard({ nutrition: estimate() });
    expect(await screen.findByText("For you: 1½ servings")).toBeTruthy();
    await userEvent.click(toggle());
    expect(screen.getByText("For a main meal, about 780 kcal, 33% of your day")).toBeTruthy();
    main.unmount();
    renderCard({ nutrition: estimate({ values: { ...estimate().values, kcal: 120 } }), categories: [makeCategory({ id: "c2", name: "Snacks" })] });
    expect(await screen.findByText("For you: 2 servings")).toBeTruthy();
    await userEvent.click(toggle());
    expect(screen.getByText("As a snack, about 240 kcal, 10% of your day")).toBeTruthy();
  });

  it("says a large suggestion for a very light recipe as a number", async () => {
    mocks.getNutritionProfile.mockResolvedValue(profile);
    renderCard({ nutrition: estimate({ values: { ...estimate().values, kcal: 40 } }), categories: dinner });
    expect(await screen.findByText("For you: 21 servings")).toBeTruthy();
    await userEvent.click(toggle());
    expect(screen.getByText("For dinner, about 840 kcal, 35% of your day")).toBeTruthy();
  });

  it("offers a signed-in person without daily needs to add them", async () => {
    renderCard({ nutrition: estimate() });
    expect(await screen.findByText("26% of a 2,000 kcal day")).toBeTruthy();
    await userEvent.click(toggle());
    expect(screen.getByText("Make it about you")).toBeTruthy();
    expect(screen.getByText("Add your daily needs to see how many servings suit you")).toBeTruthy();
  });

  it("compares one serving or one of what the recipe makes, not the whole recipe", async () => {
    mocks.getNutritionProfile.mockResolvedValue(profile);
    const baguettes = renderCard({ nutrition: estimate({ per: "unit" }), amountsTo: { amount: 3, unit: "Baguettes" }, categories: dinner });
    expect(screen.getByRole("heading", { name: "Nutrition for 1 of 3 Baguettes" })).toBeTruthy();
    expect(await screen.findByText("22% of your day")).toBeTruthy();
    expect(screen.getByRole("meter")).toBeTruthy();
    // The suggestion uses the recipe's own word as written, so it needs no singular
    expect(screen.getByText("For you: 1½ Baguettes")).toBeTruthy();
    await userEvent.click(toggle());
    expect(screen.getByText("Protein", { selector: ".nutrient-row__full" }).closest(".nutrient-row")!.textContent).toContain("%");
    baguettes.unmount();

    const loaf = renderCard({ nutrition: estimate({ per: "unit" }), amountsTo: { amount: 1, unit: "loaf" }, categories: dinner });
    expect(screen.getByRole("heading", { name: "Nutrition per loaf" })).toBeTruthy();
    expect(await screen.findByText("22% of your day")).toBeTruthy();
    loaf.unmount();

    renderCard({ nutrition: estimate({ per: "recipe" }), amountsTo: { amount: 0, unit: "" } });
    expect(screen.getByRole("heading", { name: "Nutrition for the whole recipe" })).toBeTruthy();
    await waitFor(() => expect(mocks.getNutritionProfile).toHaveBeenCalled());
    expect(screen.queryByText(/of your day|kcal day/)).toBeNull();
    expect(screen.queryByRole("meter")).toBeNull();
    await userEvent.click(toggle());
    expect(screen.getByText("Protein", { selector: ".nutrient-row__full" }).closest(".nutrient-row")!.textContent).toBe("Protein28 g");
  });

  it("keeps German labels short on a narrow card and gives screen readers the full word", async () => {
    mocks.user = null;
    await i18n.changeLanguage("de");
    try {
      renderCard({ nutrition: estimate() });
      // The calories keep to one line on a phone; the shorter share beside them wraps if it must
      const total = screen.getByText(/^Etwa \d+ kcal$/);
      expect(total.className).toContain("whitespace-nowrap");
      expect(screen.getByText(/^\d+ ?% von 2\.000 kcal$/).className).toContain("min-w-0");
      await userEvent.click(toggle());
      const carbs = screen.getByText("Kohlenh.").closest(".nutrient-row__name")!;
      expect(carbs.getAttribute("title")).toBe("Kohlenhydrate");
      expect(carbs.textContent).toContain("Kohlenhydrate");
      expect(screen.getByText("Kohlenh.").getAttribute("aria-hidden")).toBe("true");
      expect(screen.getByText("Eiweiß", { selector: ".nutrient-row__full" }).nextElementSibling).toBeNull();
    } finally {
      await i18n.changeLanguage("en");
    }
  });

  it("is not shown without an estimate or to someone who turned it off", () => {
    const empty = renderCard({ nutrition: null });
    expect(empty.container.textContent).toBe("");
    empty.unmount();
    mocks.user = { id: "u1", showNutrition: false };
    const { container } = renderCard({ nutrition: estimate() });
    expect(container.textContent).toBe("");
  });

  it("explains the numbers behind the info button", async () => {
    mocks.user = null;
    renderCard({
      nutrition: estimate(),
      ingredientCategories: [{ name: "", ingredients: [{ id: "i1", name: "Flour", amount: 200, unit: "g" }, { id: "i2", name: "Mystery spice", amount: 1, unit: "jar" }, { id: "i3", name: "Salt", amount: 0, unit: "" }, { id: "i4", name: "Spice mix", amount: 1, unit: "pinch" }] }] as never,
    });
    await userEvent.click(screen.getByRole("button", { name: "How these numbers work" }));
    const dialog = await screen.findByRole("dialog");
    expect(dialog.textContent).toContain("We add up the nutrition of each ingredient linked to a food and divide it by the servings.");
    expect(dialog.textContent).toContain("9 of 11 ingredients count here: Flour and Mystery spice have no food linked.");
    expect(dialog.textContent).toContain("Small amounts we can't weigh, like a pinch or a teaspoon of something unknown, are left out of the count.");
    expect(dialog.textContent).toContain("Without your details, the numbers compare with the EU reference intake of an adult: 2,000 kcal a day.");
    expect(dialog.textContent).toContain("Estimates, not medical advice");
    expect(dialog.textContent).not.toContain("turn nutrition off");
    expect(within(dialog).queryByRole("button", { name: "Edit daily needs" })).toBeNull();
    expect(within(dialog).queryByRole("button", { name: "Add your daily needs" })).toBeNull();
    await userEvent.click(within(dialog).getByRole("button", { name: "Done" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("offers a signed-in person without daily needs to add them from the explanation", async () => {
    renderCard({ nutrition: estimate() });
    await screen.findByText("26% of a 2,000 kcal day");
    await userEvent.click(screen.getByRole("button", { name: "How these numbers work" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).queryByRole("button", { name: "Edit daily needs" })).toBeNull();
    await userEvent.click(within(dialog).getByRole("button", { name: "Add your daily needs" }));
    expect(await screen.findByText("Daily needs page")).toBeTruthy();
  });

  it("shows how a signed-in person's day is worked out and leads to their daily needs", async () => {
    mocks.getNutritionProfile.mockResolvedValue(profile);
    renderCard({ nutrition: estimate(), categories: dinner });
    await screen.findByText("22% of your day");
    await userEvent.click(screen.getByRole("button", { name: "How these numbers work" }));
    const dialog = await screen.findByRole("dialog");
    expect(dialog.textContent).toContain("Male formula, 34 years, 180 cm, 78 kg");
    expect(dialog.textContent).toContain("1,740 kcal");
    expect(dialog.textContent).toContain("about 2,390 kcal");
    expect(dialog.textContent).toContain("turn nutrition off in Settings");
    await userEvent.click(within(dialog).getByRole("button", { name: "Edit daily needs" }));
    expect(await screen.findByText("Daily needs page")).toBeTruthy();
  });
});
