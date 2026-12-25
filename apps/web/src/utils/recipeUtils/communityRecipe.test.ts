import { describe, expect, it } from "vitest";
import { makeCommunityRecipe } from "@/test/communityFixtures";
import { makeCategory } from "@/test/recipeFixtures";
import { communityRecipePath, communityToRecipe } from "./communityRecipe";

describe("communityToRecipe", () => {
  it("has the categories of this server and the stars of its own, and nothing that belongs to an account here", () => {
    const dinner = makeCategory({ id: "c1", name: "Dinner" });
    const recipe = communityToRecipe(makeCommunityRecipe({ categoryIds: ["c1"], otherCategories: ["Noodles"] }), [dinner]);
    expect(recipe).toMatchObject({ title: "Miso ramen", visibility: "public", categories: [dinner], community: { average: 4.8, count: 31, mine: null }, owner: { id: "", displayName: "Tom" }, hasCover: false, labelIds: [] });
    expect(recipe).not.toHaveProperty("server");
  });

  it("keeps the address in one piece", () => {
    expect(communityRecipePath("a_b-c", "r/1")).toBe("/communities/a_b-c/recipe/r%2F1");
  });
});
