import type { RecipeOverview } from "@/models/recipe";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import * as recipeFacts from "@/utils/recipeUtils/recipeFacts";
import { RecipeCard } from "./recipeCard";

const recipe = (ownerId: string, displayName: string) =>
  ({
    id: "r1",
    title: "Green curry",
    owner: { id: ownerId, username: displayName.toLowerCase().replaceAll(" ", "-"), displayName },
    totalTime: 600,
    hasCover: false,
    categoryIds: [],
    categories: [],
    labelIds: [],
    visibility: "public",
    difficulty: 0,
    imageVersion: 0,
    stepPictureIds: [],
    rating: null,
    community: { average: null, count: 0, mine: null },
  }) as unknown as RecipeOverview;

const renderCard = (overrides: { ownerId?: string; name?: string; viewerId?: string } = {}) =>
  render(
    <MemoryRouter>
      <RecipeCard recipe={recipe(overrides.ownerId ?? "u2", overrides.name ?? "Anna")} labels={[]} viewerId={overrides.viewerId ?? "u1"} />
    </MemoryRouter>
  );

describe("recipe card", () => {
  it("opens the recipe from the picture and title and the profile from the owner's name", () => {
    renderCard();
    expect(screen.getByRole("link", { name: /Green curry/ }).getAttribute("href")).toBe("/recipe/r1");
    expect(screen.getByRole("link", { name: "by Anna" }).getAttribute("href")).toBe("/u/anna");
  });

  it("leaves out the owner on request and still shows the community rating, not the owner's own", () => {
    render(
      <MemoryRouter>
        <RecipeCard recipe={{ ...recipe("u2", "Anna"), rating: null, community: { average: 4.5, count: 2, mine: null } }} labels={[]} viewerId="u1" hideOwner />
      </MemoryRouter>
    );
    expect(screen.queryByText("by Anna")).toBeNull();
    expect(screen.getByText("★ 4.5")).toBeTruthy();
  });

  it("marks someone else's household recipe, but not their public one", () => {
    const { rerender } = render(
      <MemoryRouter>
        <RecipeCard recipe={{ ...recipe("u2", "Anna"), visibility: "household" }} labels={[]} viewerId="u1" />
      </MemoryRouter>
    );
    expect(screen.getByRole("img", { name: "Household" })).toBeTruthy();
    rerender(
      <MemoryRouter>
        <RecipeCard recipe={recipe("u2", "Anna")} labels={[]} viewerId="u1" />
      </MemoryRouter>
    );
    expect(screen.queryByRole("img", { name: "Household" })).toBeNull();
  });

  it("shows no time or difficulty a recipe leaves unset", () => {
    renderCard();
    expect(screen.queryByText("Easy")).toBeNull();
    expect(screen.queryByText(/min$/)).toBeNull();
  });

  it("shows the total time and the difficulty when they are set", () => {
    render(
      <MemoryRouter>
        <RecipeCard recipe={{ ...recipe("u2", "Anna"), prepTime: 600, cookingTime: 1200, difficulty: 3 }} labels={[]} viewerId="u1" />
      </MemoryRouter>
    );
    expect(screen.getByText("30 min")).toBeTruthy();
    expect(screen.getByText("Medium")).toBeTruthy();
  });

  it("names no owner for the viewer's own recipes", () => {
    renderCard({ viewerId: "u2" });
    expect(screen.queryByText("by Anna")).toBeNull();
  });

  it("shows a deleted owner without a link", () => {
    renderCard({ ownerId: "deleted-user", name: "Deleted user" });
    expect(screen.getByText("by Deleted user")).toBeTruthy();
    expect(screen.queryByRole("link", { name: "by Deleted user" })).toBeNull();
  });

  it("is not drawn again with a longer list", () => {
    const drawn = vi.spyOn(recipeFacts, "formatRecipeMeta");
    const first = recipe("u2", "Anna");
    const labels: [] = [];
    const list = (...recipes: RecipeOverview[]) => (
      <MemoryRouter>
        {recipes.map((entry) => <RecipeCard key={entry.id} recipe={entry} labels={labels} viewerId="u1" />)}
      </MemoryRouter>
    );
    const { rerender } = render(list(first));
    expect(drawn).toHaveBeenCalledTimes(1);
    rerender(list(first, { ...first, id: "r2" }));
    expect(drawn).toHaveBeenCalledTimes(2);
    drawn.mockRestore();
  });
});
