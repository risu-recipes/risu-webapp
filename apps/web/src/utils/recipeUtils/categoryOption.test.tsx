import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ChipGroup } from "@/components/fields/chipGroup/chipGroup";
import { categoryOption } from "./categoryOption";

describe("categoryOption", () => {
  it("shows a category with its icon and colour, chosen or not", () => {
    const options = [
      categoryOption({ id: "a", name: "Soup", icon: "soup", tint: "sky", mealShare: null }),
      categoryOption({ id: "b", name: "Other", icon: "pot", tint: null, mealShare: null }),
    ];
    render(<ChipGroup label="Categories" options={options} value={["a"]} onChange={() => {}} />);
    const soup = screen.getByRole("button", { name: "Soup" });
    expect(soup.getAttribute("data-tint")).toBe("sky");
    expect(soup.querySelector("svg")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Other" }).getAttribute("data-tint")).toBe("neutral");
  });
});
