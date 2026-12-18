import { describe, expect, it } from "vitest";
import { appendRecipes, reachedLastPage } from "./appendRecipes";

describe("appendRecipes", () => {
  it("adds the next page after the current one", () => {
    expect(appendRecipes([{ id: "a" }], [{ id: "b" }, { id: "c" }])).toEqual([{ id: "a" }, { id: "b" }, { id: "c" }]);
  });

  it("skips recipes that are already shown", () => {
    expect(appendRecipes([{ id: "a" }, { id: "b" }], [{ id: "b" }, { id: "c" }])).toEqual([{ id: "a" }, { id: "b" }, { id: "c" }]);
  });
});

describe("reachedLastPage", () => {
  it("ends at the page that holds the last recipe", () => {
    expect(reachedLastPage({ page: 2, pageSize: 12, total: 30 }, 12)).toBe(false);
    expect(reachedLastPage({ page: 3, pageSize: 12, total: 30 }, 6)).toBe(true);
  });

  it("ends when a page adds nothing new", () => {
    expect(reachedLastPage({ page: 2, pageSize: 12, total: 30 }, 0)).toBe(true);
  });
});
