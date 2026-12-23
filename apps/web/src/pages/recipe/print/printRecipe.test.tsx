import type { Recipe } from "../../../models/recipe";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RecipePageContext } from "../../../contexts/recipePageContext";
import { makeRecipe } from "../../../test/recipeFixtures";
import { PrintRecipe } from "./printRecipe";
import { requestPrint } from "./printRequest";

vi.mock("../../../hooks/useUnitSystem", () => ({ useUnitSystem: () => "original" }));

const progress = (amountMultiplier = 1) =>
  ({ current: 0, done: [], amountMultiplier }) as never;

const recipe = (patch: Partial<Recipe> = {}) =>
  makeRecipe({
    title: "Chili Noodles",
    description: "Sticky and dark.",
    categories: [{ id: "c1", name: "Dinner", icon: "pot", tint: null, mealShare: null }, { id: "c2", name: "Lunch", icon: "pot", tint: null, mealShare: null }],
    difficulty: 2,
    prepTime: 300,
    cookingTime: 900,
    rating: 4,
    hasCover: true,
    community: { average: 4.5, count: 3, mine: 4 },
    amountsTo: { amount: 2, unit: "servings" },
    ingredientCategories: [
      { name: "Pork", ingredients: [{ id: "i1", name: "Ground pork", amount: 450, unit: "g", info: "" }, { id: "i2", name: "Salt", amount: 0, unit: "", info: "to season" }] },
      { name: "Sauce", ingredients: [{ id: "i3", name: "Garlic", amount: 5, unit: "cloves", info: "minced" }] },
    ],
    stepCategories: [
      { name: "Render", steps: [{ id: "s1", text: "Heat oil.", ingredientRefs: [] }, { id: "s2", text: "Add pork.", ingredientRefs: [] }] },
      { name: "Sauce", steps: [{ id: "s3", text: "Add garlic.", ingredientRefs: [] }] },
    ],
    note: "Use less chili for kids.",
    sources: [{ name: "Chef Fatty", url: "https://cheffatty.com/noodles" }],
    ...patch,
  });

/** Mocks the height the browser measures for the off screen side column version. */
function mockMeasuredHeight(height: number) {
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(height);
}

function startPrinting(r: Recipe, multiplier = 1) {
  const view = render(
    <RecipePageContext value={{ recipe: r, progress: progress(multiplier) }}>
      <PrintRecipe />
    </RecipePageContext>
  );
  act(() => {
    window.dispatchEvent(new Event("beforeprint"));
  });
  return view;
}

const sheet = () => document.body.querySelector<HTMLElement>("[data-print-root] .print-sheet")!;

describe("printRecipe", () => {
  beforeEach(() => mockMeasuredHeight(500));
  afterEach(() => vi.restoreAllMocks());

  it("renders nothing until the recipe is printed, and keeps the layout afterwards (Chrome on Android captures the page after afterprint)", () => {
    const view = render(
      <RecipePageContext value={{ recipe: recipe(), progress: progress() }}>
        <PrintRecipe />
      </RecipePageContext>
    );
    expect(document.body.querySelector(".print-sheet")).toBeNull();
    act(() => {
      window.dispatchEvent(new Event("beforeprint"));
    });
    expect(sheet()).not.toBeNull();
    act(() => {
      window.dispatchEvent(new Event("afterprint"));
    });
    expect(sheet()).not.toBeNull();
    view.unmount();
  });

  it("draws the layout first and only then opens the print dialog when the Print entry asks", async () => {
    let sheetWhenPrinting: Element | null = null;
    const print = vi.spyOn(window, "print").mockImplementation(() => {
      sheetWhenPrinting = document.body.querySelector("[data-print-root] .print-sheet");
    });
    const view = render(
      <RecipePageContext value={{ recipe: recipe(), progress: progress() }}>
        <PrintRecipe />
      </RecipePageContext>
    );
    act(() => requestPrint());
    await waitFor(() => expect(print).toHaveBeenCalledOnce());
    expect(sheetWhenPrinting).not.toBeNull();
    view.unmount();
  });

  it("measures again on the next print, so a changed recipe gets the layout that fits now", () => {
    const view = startPrinting(recipe());
    expect(sheet().dataset.layout).toBe("side");
    mockMeasuredHeight(5000);
    act(() => {
      window.dispatchEvent(new Event("beforeprint"));
    });
    expect(sheet().dataset.layout).toBe("stacked");
    view.unmount();
  });

  it("ends with the Risu logo and name, and gives later pages of the stacked layout a running head", () => {
    mockMeasuredHeight(5000);
    const view = startPrinting(recipe());
    expect(sheet().querySelector("img.print-logo")?.getAttribute("src")).toBe("/logo.svg");
    expect(within(sheet()).getByText("Risu")).toBeTruthy();
    const css = sheet().querySelector("style")?.textContent ?? "";
    expect(css).toContain("content: \"Chili Noodles\"");
    expect(css).toContain("content: \"2 servings · 20 min\"");
    expect(css).toContain("@page stacked:first");
    view.unmount();
  });

  it("uses the side column when the recipe fits on a page", () => {
    startPrinting(recipe());
    expect(sheet().dataset.layout).toBe("side");
  });

  it("stacks the recipe when the side column version is taller than a page", () => {
    mockMeasuredHeight(5000);
    startPrinting(recipe());
    expect(sheet().dataset.layout).toBe("stacked");
  });

  it("prints the content without photo and rating", () => {
    startPrinting(recipe());
    const page = within(sheet());
    expect(page.getByRole("heading", { level: 1, name: "Chili Noodles" })).toBeTruthy();
    expect(page.getByText("Dinner · Lunch")).toBeTruthy();
    expect(page.getByText("Sticky and dark.")).toBeTruthy();
    expect(page.getByText("5 min")).toBeTruthy();
    expect(page.getByText("15 min")).toBeTruthy();
    expect(page.getByText("20 min")).toBeTruthy();
    expect(page.getByRole("img", { name: "Difficulty 2 of 5" })).toBeTruthy();
    expect(page.getByText("2 servings")).toBeTruthy();
    expect(page.getByText("450 g")).toBeTruthy();
    expect(page.getByText("Use less chili for kids.")).toBeTruthy();
    expect(page.getByText("Source: Chef Fatty · cheffatty.com/noodles")).toBeTruthy();
    // The only picture is the Risu logo in the footer
    expect(sheet().querySelector("img:not(.print-logo), picture")).toBeNull();
    expect(sheet().textContent).not.toMatch(/★|Rating|Community/);
  });

  it("numbers the steps across the groups", () => {
    startPrinting(recipe());
    const numbers = [...sheet().querySelectorAll(".print-step i")].map((n) => n.textContent);
    expect(numbers).toEqual(["1", "2", "3"]);
  });

  it("shows an ingredient without an amount as just its name", () => {
    startPrinting(recipe());
    const row = within(sheet()).getByText("Salt").closest(".print-ingredient")!;
    expect(row.querySelector("b")!.textContent).toBe("");
    expect(row.textContent).toContain("to season");
  });

  it("leaves out missing times, difficulty and notes", () => {
    startPrinting(recipe({ prepTime: 0, cookingTime: 0, difficulty: 0, note: "", amountsTo: { amount: 0, unit: "" } }));
    expect(sheet().textContent).not.toMatch(/0 min/);
    expect(sheet().querySelector(".print-glance")).toBeNull();
    expect(screen.queryByText("Notes")).toBeNull();
    expect(sheet().querySelector(".print-notes")).toBeNull();
  });

  it("leaves out only the cells the recipe has no value for", () => {
    startPrinting(recipe({ prepTime: 600, cookingTime: 0, difficulty: 0 }));
    const labels = [...sheet().querySelectorAll(".print-meta .print-label")].map((l) => l.textContent);
    expect(labels).toEqual(["Prep", "Total", "Makes"]);
  });

  it("scales the amounts to the servings chosen and says what they were scaled from", () => {
    startPrinting(recipe(), 2);
    const page = within(sheet());
    expect(page.getByText("900 g")).toBeTruthy();
    expect(page.getByText("4 servings")).toBeTruthy();
    expect(page.getByText("scaled from 2")).toBeTruthy();
  });

  it("does not say scaled from at the recipe's own servings", () => {
    startPrinting(recipe());
    expect(sheet().textContent).not.toContain("scaled from");
  });
});
