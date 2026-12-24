import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeOverview, makeRecipe } from "@/test/recipeFixtures";
import { forgetLibrary, loadLibrary, rememberedLibrary, rememberRecipe } from "./rememberedLibrary";

const mocks = vi.hoisted(() => ({ listLibrary: vi.fn(), listAllDiscover: vi.fn() }));
vi.mock("@/api/library", () => ({ listLibrary: mocks.listLibrary }));
vi.mock("@/api/discover", () => ({ listAllDiscover: mocks.listAllDiscover }));

const viewer = { userId: "u1", membership: 0 };
const other = { id: "u2", username: "anna", displayName: "Anna" };
const titles = () => rememberedLibrary(viewer)?.recipes.map(({ title }) => title);

describe("rememberRecipe", () => {
  beforeEach(async () => {
    forgetLibrary();
    mocks.listLibrary.mockImplementation(async () => ({ recipes: [makeOverview({ id: "r1", title: "Soup" }), makeOverview({ id: "r2", title: "Rice", owner: other })], stubs: [] }));
    await loadLibrary(viewer);
  });

  it("replaces the entry of a recipe that changed, whoever owns it", () => {
    rememberRecipe(makeRecipe({ id: "r1", title: "Stew" }), "u1");
    rememberRecipe(makeRecipe({ id: "r2", title: "Fried rice", owner: other }), "u1");
    expect(titles()).toEqual(["Stew", "Fried rice"]);
    expect(rememberedLibrary(viewer)?.recipes[0]).not.toHaveProperty("stepCategories");
  });

  it("adds a new recipe of the viewer, but none of somebody else, which may not belong in the list", () => {
    rememberRecipe(makeRecipe({ id: "r3", title: "Cake" }), "u1");
    rememberRecipe(makeRecipe({ id: "r4", title: "Pie", owner: other }), "u1");
    expect(titles()).toEqual(["Cake", "Soup", "Rice"]);
  });

  it("keeps the list as it is for a recipe that did not change", () => {
    const before = rememberedLibrary(viewer);
    rememberRecipe(makeRecipe({ id: "r1", title: "Soup" }), "u1");
    expect(rememberedLibrary(viewer)).toBe(before);
  });

  it("leaves the list of another person alone", () => {
    rememberRecipe(makeRecipe({ id: "r1", title: "Stew" }), "u2");
    rememberRecipe(makeRecipe({ id: "r1", title: "Stew" }));
    expect(titles()).toEqual(["Soup", "Rice"]);
  });

  it("hands out the same list when the server answers what is remembered by then", async () => {
    rememberRecipe(makeRecipe({ id: "r1", title: "Stew" }), "u1");
    const before = rememberedLibrary(viewer);
    mocks.listLibrary.mockResolvedValue(structuredClone(before));
    expect(await loadLibrary(viewer)).toBe(before);
  });
});
