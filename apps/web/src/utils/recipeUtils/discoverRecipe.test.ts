import type { DiscoverRecipe } from "@risu/shared/community";
import { describe, expect, it } from "vitest";
import { discoverRecipeKey, discoverRecipePath, discoverRecipePhoto } from "./discoverRecipe";

const coverPosition = { x: 50, y: 50 };
const here = { id: "1", title: "Soup", hasCover: true, coverPosition, imageVersion: 3 } as DiscoverRecipe;
const elsewhere = { id: "1", title: "Pie", server: { key: "source.themealdb", name: "TheMealDB" }, coverThumbUrl: "/thumb", coverPosition } as DiscoverRecipe;

describe("recipes of Discover", () => {
  it("are told apart when another server uses the same id", () => {
    expect(discoverRecipeKey(here)).toBe("1");
    expect(discoverRecipeKey(elsewhere)).toBe("source.themealdb/1");
  });

  it("open on their own page", () => {
    expect(discoverRecipePath(here)).toBe("/recipe/1");
    expect(discoverRecipePath(elsewhere)).toBe("/communities/source.themealdb/recipe/1");
  });

  it("show the picture from where it is", () => {
    expect(discoverRecipePhoto(here)).toEqual({ recipe: here });
    expect(discoverRecipePhoto(elsewhere)).toEqual({ recipe: { id: "1", title: "Pie", coverPosition, hasCover: true, imageVersion: 0 }, src: "/thumb" });
  });
});
