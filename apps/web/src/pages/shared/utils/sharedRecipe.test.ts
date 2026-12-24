import type { SharedRecipe } from "@risu/shared/share";
import { describe, expect, it } from "vitest";
import { ApiRequestError } from "@/api/client";
import { sharedErrorOf, sharedToRecipe } from "./sharedRecipe";

const shared: SharedRecipe = {
  title: "Plum cake",
  description: "Sweet",
  language: "en",
  difficulty: 2,
  prepTime: 600,
  cookingTime: 1800,
  amountsTo: { amount: 8, unit: "slices" },
  ingredientCategories: [{ name: "", ingredients: [{ id: "i1", name: "Plums", amount: 500, unit: "g" }] }],
  stepCategories: [{ name: "", steps: [{ id: "s1", text: "Bake.", ingredientRefs: [] }] }],
  note: "",
  sources: [],
  owner: { displayName: "Jan" },
  totalTime: 2400,
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-02T00:00:00.000Z",
  coverUrl: "/api/v1/shared/t/images/cover",
  coverThumbUrl: "/api/v1/shared/t/images/cover-thumb",
  coverPosition: { x: 20, y: 80 },
  stepPictureUrls: { s1: "/api/v1/shared/t/images/steps/s1" },
  ingredientFoods: {},
  nutrition: null,
};

describe("sharedToRecipe", () => {
  it("keeps the recipe and fills what a link does not tell with neutral values", () => {
    const recipe = sharedToRecipe(shared);
    expect(recipe).toMatchObject({ title: "Plum cake", totalTime: 2400, owner: { id: "", displayName: "Jan" }, rating: null, labelIds: [], categories: [] });
    expect(recipe.stepCategories[0].steps[0].id).toBe("s1");
  });

  it("leaves the picture urls out, so no picture is looked up by recipe id", () => {
    const recipe = sharedToRecipe(shared);
    expect(recipe.hasCover).toBe(false);
    expect(recipe.coverPosition).toEqual({ x: 20, y: 80 });
    expect(recipe.stepPictureIds).toEqual([]);
    expect(recipe).not.toHaveProperty("stepPictureUrls");
  });
});

describe("sharedErrorOf", () => {
  it("calls a 404 a link that is gone", () => {
    expect(sharedErrorOf(new ApiRequestError(404, "not_found", "x"))).toBe("gone");
  });

  it("calls everything else a failure", () => {
    expect(sharedErrorOf(new ApiRequestError(429, undefined, "x"))).toBe("failed");
    expect(sharedErrorOf(new ApiRequestError(0, "network", "x"))).toBe("failed");
    expect(sharedErrorOf(new Error("x"))).toBe("failed");
  });
});
