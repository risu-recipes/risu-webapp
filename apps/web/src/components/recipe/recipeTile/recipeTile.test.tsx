import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { RecipeTile } from "./recipeTile";

const recipe = { id: "r1", title: "Plum cake", hasCover: false, coverPosition: { x: 50, y: 50 }, imageVersion: 0 };

const renderTile = (props: Partial<Parameters<typeof RecipeTile>[0]> = {}) =>
  render(
    <MemoryRouter>
      <RecipeTile recipe={recipe} categories={[]} meta={[{ key: "a", node: <span>by Mia</span> }, { key: "b", node: <span>4.5</span> }]} {...props} />
    </MemoryRouter>
  );

describe("recipeTile", () => {
  it("links the photo and title to the recipe, and shows the time", () => {
    renderTile({ time: "45 min" });
    expect(screen.getByRole("link", { name: /Plum cake/ }).getAttribute("href")).toBe("/recipe/r1");
    expect(screen.getByText("45 min")).toBeTruthy();
  });

  it("leaves out the time when there is none", () => {
    renderTile();
    expect(screen.queryByText(/min/)).toBeNull();
  });

  it("sets the grey line's parts apart by dots, outside the link", () => {
    renderTile();
    expect(screen.getByText("by Mia").closest("a")).toBeNull();
    expect(screen.getAllByText("·")).toHaveLength(1);
  });

  it("shows the action", () => {
    renderTile({ action: <button type="button">Save</button> });
    expect(screen.getByRole("button", { name: "Save" })).toBeTruthy();
  });
});
