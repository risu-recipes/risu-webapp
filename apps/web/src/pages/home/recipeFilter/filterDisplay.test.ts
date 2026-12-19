import { describe, expect, it } from "vitest";
import { ALL_CATEGORIES, categorySelection, chipSelection, emptyKind, formatRecipeCount, hasSheetFilters, selectChip, showsStubs } from "./filterDisplay";
import { DEFAULT_FILTER } from "./recipeFilterUrlUtils";

describe("categorySelection", () => {
  it("clears the category filter for the all toggle", () => {
    expect(categorySelection(ALL_CATEGORIES)).toEqual([]);
  });

  it("selects exactly one category otherwise", () => {
    expect(categorySelection("c1")).toEqual(["c1"]);
  });
});

describe("formatRecipeCount", () => {
  it("pluralizes", () => {
    expect(formatRecipeCount(0)).toBe("0 recipes");
    expect(formatRecipeCount(1)).toBe("1 recipe");
    expect(formatRecipeCount(24)).toBe("24 recipes");
  });
});

describe("emptyKind", () => {
  it("has nothing to explain while recipes are shown", () => {
    expect(emptyKind(5, 2, DEFAULT_FILTER)).toBeUndefined();
  });

  it("tells a user without recipes", () => {
    expect(emptyKind(0, 0, DEFAULT_FILTER)).toBe("none");
  });

  it("tells a search without results", () => {
    expect(emptyKind(5, 0, { ...DEFAULT_FILTER, search: "lasagne" })).toBe("search");
  });

  it("blames the filters when any is on", () => {
    expect(emptyKind(5, 0, { ...DEFAULT_FILTER, labels: ["l1"] })).toBe("filters");
    expect(emptyKind(5, 0, { ...DEFAULT_FILTER, search: "x", time: "30" })).toBe("filters");
    expect(emptyKind(5, 0, DEFAULT_FILTER)).toBe("filters");
  });
});

describe("chips", () => {
  it("selects all, a category or a source", () => {
    expect(chipSelection(DEFAULT_FILTER)).toBe(ALL_CATEGORIES);
    expect(chipSelection({ ...DEFAULT_FILTER, categories: ["c1"] })).toBe("c1");
    expect(chipSelection({ ...DEFAULT_FILTER, source: "saved" })).toBe("source:saved");
  });

  it("choosing a source clears the category and the other way round", () => {
    const category = { ...DEFAULT_FILTER, categories: ["c1"] };
    expect(selectChip(category, "source:mine")).toMatchObject({ source: "mine", categories: [] });
    expect(selectChip({ ...DEFAULT_FILTER, source: "saved" }, "c2")).toMatchObject({ source: "any", categories: ["c2"] });
    expect(selectChip({ ...DEFAULT_FILTER, source: "saved" }, ALL_CATEGORIES)).toMatchObject({ source: "any", categories: [] });
  });

  it("keeps the other filter options", () => {
    expect(selectChip({ ...DEFAULT_FILTER, time: "30", search: "x" }, "source:saved")).toMatchObject({ time: "30", search: "x" });
  });
});

describe("showsStubs", () => {
  it("shows them for all and saved while nothing narrows the list", () => {
    expect(showsStubs(DEFAULT_FILTER)).toBe(true);
    expect(showsStubs({ ...DEFAULT_FILTER, source: "saved" })).toBe(true);
  });

  it("hides them for mine, a search, or any other filter", () => {
    expect(showsStubs({ ...DEFAULT_FILTER, source: "mine" })).toBe(false);
    expect(showsStubs({ ...DEFAULT_FILTER, search: "soup" })).toBe(false);
    expect(showsStubs({ ...DEFAULT_FILTER, categories: ["c1"] })).toBe(false);
    expect(showsStubs({ ...DEFAULT_FILTER, time: "30" })).toBe(false);
  });
});

describe("hasSheetFilters", () => {
  it("ignores the category and source chips", () => {
    expect(hasSheetFilters({ ...DEFAULT_FILTER, categories: ["c1"] })).toBe(false);
    expect(hasSheetFilters({ ...DEFAULT_FILTER, source: "saved" })).toBe(false);
  });

  it("counts the settings of the filter sheet", () => {
    expect(hasSheetFilters({ ...DEFAULT_FILTER, labels: ["l1"] })).toBe(true);
    expect(hasSheetFilters({ ...DEFAULT_FILTER, time: "30" })).toBe(true);
    expect(hasSheetFilters({ ...DEFAULT_FILTER, difficulty: "hard" })).toBe(true);
    expect(hasSheetFilters({ ...DEFAULT_FILTER, visibility: "private" })).toBe(true);
  });
});
