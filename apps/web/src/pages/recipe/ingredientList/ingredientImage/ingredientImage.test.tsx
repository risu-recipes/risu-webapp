import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { IngredientImage } from "./ingredientImage";

const ingredient = { id: "i1", name: "Gochujang", amount: 2, unit: "tbsp" };

describe("ingredientImage", () => {
  it("looks the picture up by the linked food and shows its aisle's icon while there is none", () => {
    const { container } = render(<IngredientImage ingredient={ingredient} food={{ image: "Gochujang", aisle: "spices" }} />);
    expect(container.querySelector(".food-avatar")?.getAttribute("data-aisle")).toBe("spices");
    // Pictures never load in the test DOM, so the stand-in shows: the aisle's icon, not the neutral one
    expect(container.querySelector(".lucide-amphora")).not.toBeNull();
    expect(container.querySelector(".lucide-shapes")).toBeNull();
  });

  it("shows the neutral Shapes icon for an ingredient without a food", () => {
    const { container } = render(<IngredientImage ingredient={ingredient} />);
    expect(container.querySelector(".food-avatar")?.hasAttribute("data-aisle")).toBe(false);
    expect(container.querySelector(".lucide-shapes")).not.toBeNull();
  });
});
