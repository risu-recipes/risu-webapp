import { render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { IngredientImage } from "./ingredientImage";

const ingredient = { id: "i1", name: "Grandma Miller's secret mix", amount: 2, unit: "tbsp" };

/** The pictures the browser is asked to load */
let requested: HTMLImageElement[];

beforeEach(() => {
  requested = [];
  vi.stubGlobal("Image", class extends window.Image {
    constructor() {
      super();
      requested.push(this);
    }
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("ingredientImage", () => {
  it("asks for the linked food's picture without naming this server, and shows its aisle's icon meanwhile", () => {
    const { container } = render(<IngredientImage ingredient={ingredient} food={{ image: "Gochujang", aisle: "spices" }} />);
    expect(requested.map((image) => image.src)).toEqual(["https://www.themealdb.com/images/ingredients/gochujang-small.png"]);
    expect(requested[0].referrerPolicy).toBe("no-referrer");
    expect(container.querySelector(".food-avatar")?.getAttribute("data-aisle")).toBe("spices");
    // Pictures never load in the test DOM, so the stand-in shows: the aisle's icon, not the neutral one
    expect(container.querySelector(".lucide-amphora")).not.toBeNull();
    expect(container.querySelector(".lucide-shapes")).toBeNull();
  });

  it("shows the neutral Shapes icon for an ingredient without a food, and asks nobody for its name", () => {
    const { container } = render(<IngredientImage ingredient={ingredient} />);
    expect(requested).toEqual([]);
    expect(container.querySelector(".food-avatar")?.hasAttribute("data-aisle")).toBe(false);
    expect(container.querySelector(".lucide-shapes")).not.toBeNull();
  });
});
