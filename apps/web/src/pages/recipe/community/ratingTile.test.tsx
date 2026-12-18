import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeRecipe } from "../../../test/recipeFixtures";
import { RatingTile } from "./ratingTile";

const mocks = vi.hoisted(() => ({ rateRecipe: vi.fn(), unrateRecipe: vi.fn() }));

vi.mock("../../../api/ratings", () => ({ rateRecipe: mocks.rateRecipe, unrateRecipe: mocks.unrateRecipe }));

const renderTile = (mine: number | null, onChanged = vi.fn()) => {
  const recipe = makeRecipe({ id: "r1", community: { average: 4.5, count: 2, mine } });
  render(
    <MemoryRouter>
      <RatingTile recipe={recipe} onChanged={onChanged} />
    </MemoryRouter>
  );
  return onChanged;
};

describe("ratingTile", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.rateRecipe.mockResolvedValue({});
    mocks.unrateRecipe.mockResolvedValue({});
  });

  it("rates the recipe and reloads it", async () => {
    const onChanged = renderTile(null);
    expect(screen.getByText("Your rating")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "4 stars" }));
    expect(mocks.rateRecipe).toHaveBeenCalledWith("r1", 4);
    expect(onChanged).toHaveBeenCalled();
  });

  it("shows the given stars and removes them when tapped again", async () => {
    renderTile(3);
    expect(screen.getByRole("button", { name: "3 stars" }).getAttribute("aria-pressed")).toBe("true");
    await userEvent.click(screen.getByRole("button", { name: "3 stars" }));
    expect(mocks.unrateRecipe).toHaveBeenCalledWith("r1");
  });
});
