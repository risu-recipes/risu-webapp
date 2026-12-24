import { describe, expect, it } from "vitest";
import { findParamsOf, findSearchOf, haveRecipePath, similarResultsPath, toggled } from "./findParams";

const nothing = { start: "foods" as const, foods: [], recipes: [], from: "mine" as const, search: "" };

describe("the address of What can I cook", () => {
  it("reads the tab, the picks, the scope and the search", () => {
    expect(findParamsOf(new URLSearchParams("start=recipes&foods=egg,spinach&recipes=r1,r2&from=everyone&q=miso"))).toEqual({ start: "recipes", foods: ["egg", "spinach"], recipes: ["r1", "r2"], from: "everyone", search: "miso" });
    expect(findParamsOf(new URLSearchParams())).toEqual(nothing);
    expect(findParamsOf(new URLSearchParams("start=nowhere&from=all"))).toEqual(nothing);
  });

  it("writes only what differs from the start, and reads it back the same", () => {
    expect(findSearchOf(nothing)).toBe("");
    const params = { start: "recipes" as const, foods: ["egg", "feta"], recipes: ["r1"], from: "everyone" as const, search: "miso & co" };
    expect(findParamsOf(new URLSearchParams(findSearchOf(params)))).toEqual(params);
  });

  it("links a recipe with the foods, and the recipes like one", () => {
    expect(haveRecipePath("r1", ["egg", "feta"])).toBe("/recipe/r1?have=egg%2Cfeta");
    expect(similarResultsPath("r1")).toBe("/what-can-i-cook/results?start=recipes&recipes=r1&from=everyone");
  });

  it("adds a pick at the end and takes it away again", () => {
    expect(toggled(["egg"], "feta")).toEqual(["egg", "feta"]);
    expect(toggled(["egg", "feta"], "egg")).toEqual(["feta"]);
  });
});
