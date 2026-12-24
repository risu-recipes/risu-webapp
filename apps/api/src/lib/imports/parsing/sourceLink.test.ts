import { describe, expect, it } from "bun:test";
import { siteOf, sourcesOfLink } from "./sourceLink";

describe("the source of a link", () => {
  it("is named after the site", () => {
    expect(sourcesOfLink(" https://www.example.com/soup ")).toEqual([{ name: "example.com", url: "https://www.example.com/soup" }]);
  });

  it("is none for anything but an address", () => {
    expect(sourcesOfLink("Grandma")).toEqual([]);
    expect(sourcesOfLink(undefined)).toEqual([]);
    expect(siteOf("")).toBe("");
  });
});
