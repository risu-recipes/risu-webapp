import { describe, expect, it } from "vitest";
import { getSourceLabel, normalizeSources, parseHttpUrl } from "./normalizeSources";

describe("normalizeSources", () => {
  it("defaults to an empty array for non-arrays", () => {
    expect(normalizeSources(undefined)).toEqual([]);
    expect(normalizeSources("https://a.com")).toEqual([]);
    expect(normalizeSources({ name: "a" })).toEqual([]);
  });

  it("keeps valid entries and trims them", () => {
    expect(
      normalizeSources([{ name: " Site ", url: " https://a.com " }])
    ).toEqual([{ name: "Site", url: "https://a.com" }]);
  });

  it("coerces missing or non-string fields to empty strings", () => {
    expect(normalizeSources([{ name: "Site" }, { url: 5, name: "X" }])).toEqual([
      { name: "Site", url: "" },
      { name: "X", url: "" },
    ]);
  });

  it("drops invalid and empty entries", () => {
    expect(
      normalizeSources([null, "text", 3, [], {}, { name: " ", url: "" }])
    ).toEqual([]);
  });
});

describe("parseHttpUrl", () => {
  it("accepts http and https", () => {
    expect(parseHttpUrl("https://www.example.com/a")?.hostname).toBe("www.example.com");
    expect(parseHttpUrl("http://example.com")).not.toBeNull();
  });

  it("rejects other schemes and garbage", () => {
    expect(parseHttpUrl("javascript:alert(1)")).toBeNull();
    expect(parseHttpUrl("not a url")).toBeNull();
    expect(parseHttpUrl("")).toBeNull();
  });
});

describe("getSourceLabel", () => {
  it("prefers the name", () => {
    expect(getSourceLabel({ name: "Grandma", url: "https://example.com" })).toBe("Grandma");
  });

  it("falls back to the host of a link", () => {
    expect(getSourceLabel({ name: "", url: "https://www.example.com/a/b" })).toBe(
      "www.example.com"
    );
  });

  it("falls back to the raw text when the url is not an http link", () => {
    expect(getSourceLabel({ name: "", url: "javascript:alert(1)" })).toBe(
      "javascript:alert(1)"
    );
    expect(getSourceLabel({ name: "", url: "a cookbook" })).toBe("a cookbook");
  });
});
