import type { NutritionProfile } from "@risu/shared/nutrition/profile";
import type { RecipeNutrition as Nutrition } from "@risu/shared/recipe";
import type { PublicUser } from "@risu/shared/user";
import type { Recipe } from "../../../models/recipe";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RecipePageContext } from "../../../contexts/recipePageContext";
import { refreshCategories } from "../../../hooks/useCategories";
import { resetNutritionProfileCache } from "../../../hooks/useNutritionProfile";
import { i18n } from "../../../i18n/i18n";
import { makeCategory, makeRecipe } from "../../../test/recipeFixtures";
import { renderWithProviders } from "../../../test/renderWithProviders";
import { RecipeNutrition } from "./recipeNutrition";

const mocks = vi.hoisted(() => ({
  user: null as Partial<PublicUser> | null,
  getNutritionProfile: vi.fn(),
  listCategories: vi.fn(),
  publicContent: false,
}));
vi.mock("../../../contexts/authContext", () => ({ useAuth: () => ({ user: mocks.user }) }));
vi.mock("../../../api/nutritionProfile", () => ({ getNutritionProfile: mocks.getNutritionProfile }));
vi.mock("../../../api/categories", () => ({ listCategories: mocks.listCategories }));
vi.mock("../../../hooks/useInstance", () => ({ useInstance: () => ({ instance: { publicContent: mocks.publicContent }, isLoading: false, isError: false }) }));

const estimate = (patch: Partial<Nutrition> = {}): Nutrition => ({
  per: "serving",
  values: { kcal: 520, protein: 28, fat: 26, saturatedFat: 8, carbs: 43, sugar: 5, fibre: 2, salt: 1.5 },
  counted: 9,
  total: 11,
  ...patch,
});

/** Born 1992, 180 cm, 78 kg, lightly active: about 2,390 kcal a day */
const profile: NutritionProfile = { formula: "male", birthYear: 1992, heightCm: 180, weightKg: 78, activity: "light", goalPercent: 0, ownKcal: null, updatedAt: "2026-12-22T10:00:00.000Z" };

const dinner = [makeCategory({ id: "c1", name: "Dinner", mealShare: 35 })];

function renderCard(patch: Partial<Recipe>) {
  return renderWithProviders(
    <RecipePageContext value={{ recipe: makeRecipe(patch), progress: { current: 0, done: [], amountMultiplier: 1 } as never }}>
      <RecipeNutrition />
    </RecipePageContext>,
    { otherRoutes: { "/settings/nutrition": "Daily needs page" } }
  );
}

const toggle = () => screen.getByRole("button", { name: /Nutrition|Nährwerte/ });
/** The line under the suggestion and the label under the bar's mark; both hold the category's name in a `bdi` */
const mealLine = () => document.querySelector(".nutrition-box .hint")?.textContent?.replaceAll("\u00A0", " ");
const markLabel = () => document.querySelector(".nutrition-day__mark-label")?.textContent?.replaceAll("\u00A0", " ");
const meterName = () => screen.getByRole("meter").getAttribute("aria-label")?.replaceAll("\u00A0", " ");

describe("the nutrition card", () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-22T12:00:00Z"));
    resetNutritionProfileCache();
    mocks.user = { id: "u1", showNutrition: true, units: "metric" };
    mocks.getNutritionProfile.mockReset().mockResolvedValue(null);
    mocks.listCategories.mockReset().mockResolvedValue([]);
    mocks.publicContent = false;
    refreshCategories();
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

  it("shows a light serving in whole kcal and a share under one percent as <1%", async () => {
    mocks.user = null;
    renderCard({ nutrition: estimate({ values: { kcal: 5, protein: 0.3, fat: 0, saturatedFat: 0, carbs: 0.8, sugar: 0.2, fibre: 0, salt: 0.2 } }) });
    expect(screen.getByText("About 5 kcal")).toBeTruthy();
    expect(screen.getByText("<1% of a 2,000 kcal day")).toBeTruthy();
    await userEvent.click(toggle());
    const fat = screen.getByText("Fat").closest(".nutrient-row")!;
    expect(fat.textContent).toContain("0%");
    const salt = screen.getByText("Salt").closest(".nutrient-row")!;
    expect(salt.textContent).toContain("3%");
    const carbs = screen.getByText("Carbs").closest(".nutrient-row")!;
    expect(carbs.textContent).toContain("<1%");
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
    expect(meterName()).toBe("22% of your 2,390 kcal day. Dinner: about 35%");
    await userEvent.click(toggle());
    expect(screen.getByText("For you: 1½ servings")).toBeTruthy();
    expect(mealLine()).toBe("Dinner: about 780 kcal, 33% of your day");
    expect(markLabel()).toBe("Dinner · 35%");
    expect(screen.getByText("Share of your day")).toBeTruthy();
    await userEvent.click(screen.getByRole("link", { name: "Edit daily needs" }));
    expect(await screen.findByText("Daily needs page")).toBeTruthy();
  });

  it("takes a recipe in no category with a share as a main meal, and names the category with the largest share as written", async () => {
    mocks.getNutritionProfile.mockResolvedValue(profile);
    const main = renderCard({ nutrition: estimate(), categories: [makeCategory({ id: "c3", name: "Breakfast" })] });
    expect(await screen.findByText("For you: 1½ servings")).toBeTruthy();
    expect(meterName()).toBe("22% of your 2,390 kcal day. Main meal: about 35%");
    await userEvent.click(toggle());
    expect(mealLine()).toBe("Main meal: about 780 kcal, 33% of your day");
    expect(markLabel()).toBe("Main meal · 35%");
    main.unmount();
    const categories = [makeCategory({ id: "c2", name: "Kleinigkeiten", mealShare: 10 }), makeCategory({ id: "c4", name: "Quick & Easy" })];
    renderCard({ nutrition: estimate({ values: { ...estimate().values, kcal: 120 } }), categories });
    expect(await screen.findByText("For you: 2 servings")).toBeTruthy();
    expect(meterName()).toBe("5% of your 2,390 kcal day. Kleinigkeiten: about 10%");
    await userEvent.click(toggle());
    expect(mealLine()).toBe("Kleinigkeiten: about 240 kcal, 10% of your day");
    expect(markLabel()).toBe("Kleinigkeiten · 10%");
    // Near the start of the bar the label leans right of the mark, so it stays on the card
    expect(document.querySelector<HTMLElement>(".nutrition-day__mark-label")!.style.transform).toBe("translateX(-10%)");
    expect(screen.getAllByText("Kleinigkeiten", { selector: "bdi" })).toHaveLength(2);
  });

  it("names the meal in German with du", async () => {
    mocks.getNutritionProfile.mockResolvedValue(profile);
    await i18n.changeLanguage("de");
    try {
      const breakfast = renderCard({ nutrition: estimate(), categories: [makeCategory({ id: "c5", name: "Frühstück", mealShare: 25 })] });
      expect(await screen.findByText("Für dich: 1 Portion")).toBeTruthy();
      expect(meterName()).toBe("22 % deines Tages mit 2.390 kcal. Frühstück: etwa 25 %");
      await userEvent.click(toggle());
      expect(mealLine()).toBe("Frühstück: etwa 520 kcal, 22 % deines Tages");
      expect(markLabel()).toBe("Frühstück · 25 %");
      breakfast.unmount();
      renderCard({ nutrition: estimate() });
      expect(await screen.findByText("Für dich: 1½ Portionen")).toBeTruthy();
      await userEvent.click(toggle());
      expect(mealLine()).toBe("Hauptmahlzeit: etwa 780 kcal, 33 % deines Tages");
      expect(markLabel()).toBe("Hauptmahlzeit · 35 %");
    } finally {
      await i18n.changeLanguage("en");
    }
  });

  it("calls a recipe a light dish instead of suggesting more than 20 servings", async () => {
    mocks.getNutritionProfile.mockResolvedValue(profile);
    renderCard({ nutrition: estimate({ values: { ...estimate().values, kcal: 40 } }), categories: dinner });
    expect(await screen.findByText("A light dish: about 40 kcal a serving")).toBeTruthy();
    expect(screen.queryByText(/For you/)).toBeNull();
    await userEvent.click(toggle());
    // Once on the opened card, without the line about the suggested servings' energy
    expect(screen.getAllByText("A light dish: about 40 kcal a serving")).toHaveLength(1);
    expect(mealLine()).toBeUndefined();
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
    expect(dialog.textContent).toContain("A meal gets a share of your day from the recipe's categories, as set on this server. A recipe in several takes the largest.");
    // A visitor on a server that keeps its content to itself (also on a shared link) gets the main meal share as text
    expect(within(dialog).queryByRole("list", { name: "Share of the day per category" })).toBeNull();
    expect(mocks.listCategories).not.toHaveBeenCalled();
    expect(dialog.textContent?.replaceAll("\u00A0", " ")).toContain("A recipe in no category with a share counts as a main meal, 35%.");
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

  it("lists the server's shares of the day per category in the explanation, each as a chip in its colour", async () => {
    mocks.listCategories.mockResolvedValue([
      makeCategory({ id: "b", name: "Breakfast", icon: "egg", tint: "breakfast", mealShare: 25 }),
      makeCategory({ id: "d", name: "Dessert", icon: "dessert", tint: null, mealShare: 10 }),
      makeCategory({ id: "di", name: "Dinner", icon: "main", tint: "dinner", mealShare: 35 }),
      makeCategory({ id: "q", name: "Quick & Easy", mealShare: null }),
    ]);
    renderCard({ nutrition: estimate() });
    await userEvent.click(screen.getByRole("button", { name: "How these numbers work" }));
    const dialog = await screen.findByRole("dialog");
    const table = await within(dialog).findByRole("list", { name: "Share of the day per category" });
    const rows = within(table).getAllByRole("listitem");
    expect(rows.map((row) => row.textContent)).toEqual(["Dinner35%", "Breakfast25%", "Dessert10%", "Anything else (main meal)35%"]);
    const chip = rows[0].querySelector(".category-pill")!;
    expect(chip.getAttribute("data-tint")).toBe("dinner");
    expect(chip.querySelector("svg")).toBeTruthy();
    expect(rows[2].querySelector(".category-pill")!.getAttribute("data-tint")).toBe("neutral");
    expect(dialog.textContent).not.toContain("Quick & Easy");
  });

  it("keeps the main meal row when no category has a share, or the categories cannot be loaded", async () => {
    mocks.listCategories.mockResolvedValue([makeCategory({ id: "q", name: "Quick & Easy", mealShare: null })]);
    const empty = renderCard({ nutrition: estimate() });
    await userEvent.click(screen.getByRole("button", { name: "How these numbers work" }));
    let table = await within(await screen.findByRole("dialog")).findByRole("list", { name: "Share of the day per category" });
    expect(within(table).getAllByRole("listitem").map((row) => row.textContent)).toEqual(["Anything else (main meal)35%"]);
    empty.unmount();

    vi.spyOn(console, "error").mockImplementation(() => {});
    refreshCategories();
    mocks.listCategories.mockRejectedValue(new Error("offline"));
    renderCard({ nutrition: estimate() });
    await userEvent.click(screen.getByRole("button", { name: "How these numbers work" }));
    const dialog = await screen.findByRole("dialog");
    table = await within(dialog).findByRole("list", { name: "Share of the day per category" });
    expect(within(table).getAllByRole("listitem").map((row) => row.textContent)).toEqual(["Anything else (main meal)35%"]);
    expect(dialog.textContent).toContain("The recommended amount is rounded to the nearest half.");
  });

  it("lists the shares for a visitor while the server shows public content", async () => {
    mocks.user = null;
    mocks.publicContent = true;
    mocks.listCategories.mockResolvedValue([makeCategory({ id: "b", name: "Breakfast", mealShare: 25 })]);
    renderCard({ nutrition: estimate() });
    await userEvent.click(screen.getByRole("button", { name: "How these numbers work" }));
    const dialog = await screen.findByRole("dialog");
    const table = await within(dialog).findByRole("list", { name: "Share of the day per category" });
    expect(within(table).getAllByRole("listitem").map((row) => row.textContent)).toEqual(["Breakfast25%", "Anything else (main meal)35%"]);
    expect(dialog.textContent).not.toContain("counts as a main meal, 35%.");
  });

  it("shows a category name with angle brackets as written, never as markup", async () => {
    mocks.getNutritionProfile.mockResolvedValue(profile);
    renderCard({ nutrition: estimate(), categories: [makeCategory({ id: "v", name: "<Vegan> Breakfast", mealShare: 25 })] });
    await screen.findByText("22% of your day");
    await userEvent.click(toggle());
    expect(markLabel()).toBe("<Vegan> Breakfast · 25%");
    expect(mealLine()?.startsWith("<Vegan> Breakfast: about ")).toBe(true);
    expect(document.querySelector(".nutrition-box .hint bdi")?.textContent).toBe("<Vegan> Breakfast");
  });
});
