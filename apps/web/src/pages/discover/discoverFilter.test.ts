import type { DiscoverFilter } from "./discoverFilter";
import { discoverQuerySchema } from "@risu/shared/recipe";
import { describe, expect, it } from "vitest";
import { discoverFilterToParams, effectiveSort, parseDiscoverFilter, sortOptions, toDiscoverQuery } from "./discoverFilter";

const DEFAULT_DISCOVER_FILTER: DiscoverFilter = { view: "recipes", search: "", language: undefined, category: undefined, from: undefined, sort: undefined };

describe("discover filter", () => {
  it("reads the filter from the URL and ignores what it does not know", () => {
    const params = new URLSearchParams("q=curry&language=de&category=c1&sort=rating&view=collections&from=here");
    expect(parseDiscoverFilter(params)).toEqual({ view: "collections", search: "curry", language: "de", category: "c1", from: "here", sort: "rating" });
    // The default sort in the address is no choice; with a search it is one
    expect(parseDiscoverFilter(new URLSearchParams("sort=rating")).sort).toBeUndefined();
    expect(parseDiscoverFilter(new URLSearchParams("q=soup&sort=relevance")).sort).toBeUndefined();
    expect(parseDiscoverFilter(new URLSearchParams("language=Deutsch&sort=relevance&view=x"))).toEqual(DEFAULT_DISCOVER_FILTER);
  });

  it("cuts a search text that is longer than the server takes, so a long link still finds something", () => {
    const { search } = parseDiscoverFilter(new URLSearchParams({ q: `curry ${"x".repeat(200)}` }));
    expect(search).toHaveLength(100);
    expect(toDiscoverQuery({ ...DEFAULT_DISCOVER_FILTER, search }).q).toBe(search);
    expect(discoverQuerySchema.safeParse(toDiscoverQuery({ ...DEFAULT_DISCOVER_FILTER, search })).success).toBe(true);
  });

  it("writes only what differs from the default", () => {
    expect(discoverFilterToParams(DEFAULT_DISCOVER_FILTER).toString()).toBe("");
    const filter = { view: "collections", search: "a b", language: "en", category: "c1", from: "k1", sort: "newest" } as const;
    expect(parseDiscoverFilter(discoverFilterToParams(filter))).toEqual(filter);
    expect(discoverFilterToParams({ ...DEFAULT_DISCOVER_FILTER, sort: "rating" }).toString()).toBe("");
    expect(discoverFilterToParams({ ...DEFAULT_DISCOVER_FILTER, search: "soup", sort: "rating" }).toString()).toBe("q=soup&sort=rating");
    expect(discoverFilterToParams({ ...DEFAULT_DISCOVER_FILTER, search: "soup", sort: "relevance" }).toString()).toBe("q=soup");
  });

  it("sorts by rating, and by relevance while searching, unless a sort was chosen", () => {
    expect(effectiveSort({ search: "", sort: undefined })).toBe("rating");
    expect(effectiveSort({ search: " ", sort: undefined })).toBe("rating");
    expect(effectiveSort({ search: "soup", sort: undefined })).toBe("relevance");
    expect(effectiveSort({ search: "soup", sort: "rating" })).toBe("rating");
  });

  it("builds the API query without empty parts", () => {
    expect(toDiscoverQuery({ ...DEFAULT_DISCOVER_FILTER, search: " soup ", language: "de" })).toEqual({ q: "soup", language: "de", category: undefined, from: "everywhere", sort: "relevance" });
    expect(toDiscoverQuery(DEFAULT_DISCOVER_FILTER)).toEqual({ q: undefined, language: undefined, category: undefined, from: "everywhere", sort: "rating" });
  });

  it("offers relevance only with a search", () => {
    expect(sortOptions(true)).toEqual(["relevance", "rating", "newest"]);
    expect(sortOptions(false)).toEqual(["rating", "newest"]);
  });
});
