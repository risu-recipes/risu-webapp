import { describe, expect, it } from "bun:test";
import { imageKey, imageOwner, imageStepId, recipeFolder } from "./keys";

describe("storage keys", () => {
  it("follows the documented layout", () => {
    expect(imageKey({ kind: "cover", recipeId: "r1" })).toBe("recipes/r1/cover.webp");
    expect(imageKey({ kind: "cover-thumb", recipeId: "r1" })).toBe("recipes/r1/cover-thumb.webp");
    expect(imageKey({ kind: "step", recipeId: "r1", stepId: "s1" })).toBe("recipes/r1/steps/s1.webp");
    expect(imageKey({ kind: "avatar", userId: "u1" })).toBe("avatars/u1.webp");
    expect(imageKey({ kind: "collection-cover", collectionId: "c1" })).toBe("collections/c1/cover.webp");
    expect(imageKey({ kind: "collection-cover-thumb", collectionId: "c1" })).toBe("collections/c1/cover-thumb.webp");
  });

  it("puts everything of a recipe in its folder", () => {
    const folder = recipeFolder("r1");
    expect(imageKey({ kind: "cover", recipeId: "r1" }).startsWith(`${folder}/`)).toBe(true);
    expect(imageKey({ kind: "step", recipeId: "r1", stepId: "s1" }).startsWith(`${folder}/`)).toBe(true);
  });

  it("names the owner", () => {
    expect(imageOwner({ kind: "step", recipeId: "r1", stepId: "s1" })).toEqual({ ownerType: "recipe", ownerId: "r1" });
    expect(imageOwner({ kind: "avatar", userId: "u1" })).toEqual({ ownerType: "user", ownerId: "u1" });
    expect(imageOwner({ kind: "collection-cover", collectionId: "c1" })).toEqual({ ownerType: "collection", ownerId: "c1" });
    expect(imageStepId({ kind: "step", recipeId: "r1", stepId: "s1" })).toBe("s1");
    expect(imageStepId({ kind: "cover", recipeId: "r1" })).toBeNull();
  });

  it("refuses ids that could escape their folder", () => {
    expect(() => recipeFolder("../x")).toThrow();
    expect(() => recipeFolder("a/b")).toThrow();
    expect(() => recipeFolder("")).toThrow();
    expect(() => imageKey({ kind: "step", recipeId: "r1", stepId: ".." })).toThrow();
    expect(() => imageKey({ kind: "avatar", userId: "a/../b" })).toThrow();
    expect(() => imageKey({ kind: "collection-cover", collectionId: "../c" })).toThrow();
  });
});
