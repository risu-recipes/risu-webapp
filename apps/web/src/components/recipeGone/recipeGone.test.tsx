import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { RecipeGone } from "./recipeGone";

const renderGone = (deleted: boolean) =>
  render(
    <MemoryRouter>
      <RecipeGone deleted={deleted} />
    </MemoryRouter>
  );

describe("recipeGone", () => {
  it("says the recipe was deleted when that is known, and leads back to the list", () => {
    renderGone(true);
    expect(screen.getByRole("heading", { name: "This recipe was deleted" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Back to recipes" }).getAttribute("href")).toBe("/");
  });

  it("does not claim deleted otherwise: it may only not be shared with the viewer", () => {
    renderGone(false);
    expect(screen.getByRole("heading", { name: "This recipe is not available" })).toBeTruthy();
    expect(screen.getByText("It was deleted or is not shared with you.")).toBeTruthy();
  });
});
