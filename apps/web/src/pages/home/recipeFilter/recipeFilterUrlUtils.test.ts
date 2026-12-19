import type { SortConfig } from "../../../utils/recipeUtils/sortUtils";
import type {
  RecipeFilterData,
} from "./recipeFilterUrlUtils";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_FILTER,
  DEFAULT_SORT,
  filterAndSortToSearchParams,
  hasActiveFilters,
  parseFilterFromSearchParams,
  parseSortFromSearchParams,
} from "./recipeFilterUrlUtils";

const params = (query: string) => new URLSearchParams(query);
const valid = new Set(["c1", "c2"]);

describe("parseFilterFromSearchParams", () => {
  it("returns the default filter for empty params", () => {
    expect(parseFilterFromSearchParams(params(""), valid)).toEqual(DEFAULT_FILTER);
  });

  it("reads every option", () => {
    const result = parseFilterFromSearchParams(
      params("q=soup&categories=c1,c2&labels=l1&source=saved&visibility=household&time=30&difficulty=hard"),
      valid,
      new Set(["l1", "l2"])
    );
    expect(result).toEqual({
      search: "soup",
      categories: ["c1", "c2"],
      labels: ["l1"],
      source: "saved",
      visibility: "household",
      time: "30",
      difficulty: "hard",
    });
  });

  it("drops unknown categories", () => {
    const result = parseFilterFromSearchParams(params("categories=c1,nope,c2"), valid);
    expect(result.categories).toEqual(["c1", "c2"]);
  });

  it("drops unknown labels once the labels are known", () => {
    const known = new Set(["l1"]);
    expect(parseFilterFromSearchParams(params("labels=l1,nope"), valid, known).labels).toEqual(["l1"]);
    expect(parseFilterFromSearchParams(params("labels=l1,nope"), valid).labels).toEqual(["l1", "nope"]);
  });

  it("ignores the labels, the visibility and the source the sheet does not offer", () => {
    const filter = parseFilterFromSearchParams(params("labels=l1&visibility=private&source=mine"), valid, new Set(), { labels: false, visibility: false, source: false });
    expect(filter).toMatchObject({ labels: [], visibility: "any", source: "any" });
  });

  it("falls back to any visibility for an unknown one", () => {
    expect(parseFilterFromSearchParams(params("visibility=secret"), valid).visibility).toBe("any");
  });

  it("keeps all categories while the valid set is still empty (not loaded)", () => {
    const result = parseFilterFromSearchParams(params("categories=c1,nope"), new Set());
    expect(result.categories).toEqual(["c1", "nope"]);
  });

  it("ignores empty entries in the category list", () => {
    expect(parseFilterFromSearchParams(params("categories=,c1,,"), valid).categories).toEqual(["c1"]);
  });

  it("falls back to any for invalid time and difficulty", () => {
    const result = parseFilterFromSearchParams(params("time=45&difficulty=extreme"), valid);
    expect(result.time).toBe("any");
    expect(result.difficulty).toBe("any");
  });
});

describe("parseSortFromSearchParams", () => {
  it("defaults to newest first", () => {
    expect(parseSortFromSearchParams(params(""))).toEqual(DEFAULT_SORT);
  });

  it("reads type and order", () => {
    expect(parseSortFromSearchParams(params("sort=title&order=asc"))).toEqual({
      type: "title",
      direction: true,
    });
  });

  it("falls back to the default type for an unknown sort and treats other orders as descending", () => {
    expect(parseSortFromSearchParams(params("sort=banana&order=up"))).toEqual({
      type: "createdOn",
      direction: false,
    });
  });

  it("treats an old link sorted by id like any unknown sort", () => {
    expect(parseSortFromSearchParams(params("sort=id&order=asc")).type).toBe("createdOn");
  });
});

describe("filterAndSortToSearchParams", () => {
  it("writes nothing for defaults", () => {
    expect(filterAndSortToSearchParams(DEFAULT_FILTER, DEFAULT_SORT).toString()).toBe("");
  });

  it("writes only the options that differ from the default", () => {
    const result = filterAndSortToSearchParams(
      { ...DEFAULT_FILTER, time: "60" },
      { type: "rating", direction: false }
    );
    expect(result.toString()).toBe("time=60&sort=rating");
  });

  it("writes the order when only the direction differs", () => {
    const result = filterAndSortToSearchParams(DEFAULT_FILTER, { ...DEFAULT_SORT, direction: true });
    expect(result.toString()).toBe("order=asc");
  });

  it("round-trips a full filter and sort", () => {
    const filter: RecipeFilterData = {
      search: "tomato & basil",
      categories: ["c1", "c2"],
      labels: ["l1"],
      source: "mine",
      visibility: "private",
      time: "30",
      difficulty: "medium",
    };
    const sort: SortConfig = { type: "totalTime", direction: true };
    const url = filterAndSortToSearchParams(filter, sort);
    expect(parseFilterFromSearchParams(url, valid, new Set(["l1"]))).toEqual(filter);
    expect(parseSortFromSearchParams(url)).toEqual(sort);
  });

  it("round-trips the defaults", () => {
    const url = filterAndSortToSearchParams(DEFAULT_FILTER, DEFAULT_SORT);
    expect(parseFilterFromSearchParams(url, valid)).toEqual(DEFAULT_FILTER);
    expect(parseSortFromSearchParams(url)).toEqual(DEFAULT_SORT);
  });
});

describe("labels and visibility in the URL", () => {
  it("round-trips", () => {
    const filter = { ...DEFAULT_FILTER, labels: ["l1", "l2"], visibility: "public" as const };
    const query = filterAndSortToSearchParams(filter, DEFAULT_SORT);
    expect(query.toString()).toBe("labels=l1%2Cl2&visibility=public");
    expect(parseFilterFromSearchParams(query, valid)).toEqual(filter);
  });
});

describe("source in the URL", () => {
  it("ignores an unknown source", () => {
    expect(parseFilterFromSearchParams(params("source=nope"), valid).source).toBe("any");
  });

  it("is written only when it is not any", () => {
    expect(filterAndSortToSearchParams({ ...DEFAULT_FILTER, source: "mine" }, DEFAULT_SORT).toString()).toBe("source=mine");
  });
});

describe("hasActiveFilters", () => {
  it("ignores the search text", () => {
    expect(hasActiveFilters({ ...DEFAULT_FILTER, search: "soup" })).toBe(false);
  });

  it.each([
    { categories: ["c1"] },
    { labels: ["l1"] },
    { source: "saved" as const },
    { visibility: "private" as const },
    { time: "30" as const },
    { difficulty: "easy" as const },
  ])("is true for %o", (patch) => {
    expect(hasActiveFilters({ ...DEFAULT_FILTER, ...patch })).toBe(true);
  });
});
