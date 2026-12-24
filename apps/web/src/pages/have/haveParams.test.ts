import { describe, expect, it } from "vitest";
import { haveParamsOf, haveRecipePath, haveSearchOf } from "./haveParams";

describe("the URL of What I have", () => {
  it("reads the foods, the scope and the category", () => {
    expect(haveParamsOf(new URLSearchParams("view=have&foods=egg,spinach&from=everyone&category=c1"))).toEqual({ foods: ["egg", "spinach"], scope: "everyone", category: "c1" });
    expect(haveParamsOf(new URLSearchParams("view=have"))).toEqual({ foods: [], scope: "mine", category: null });
    expect(haveParamsOf(new URLSearchParams("view=have&from=all")).scope).toBe("mine");
  });

  it("writes only what differs from the start, and reads it back the same", () => {
    expect(haveSearchOf({ foods: [], scope: "mine", category: null }).toString()).toBe("view=have");
    const params = { foods: ["egg", "feta"], scope: "everyone" as const, category: "c1" };
    expect(haveParamsOf(haveSearchOf(params))).toEqual(params);
  });

  it("links a recipe with the foods", () => {
    expect(haveRecipePath("r1", ["egg", "feta"])).toBe("/recipe/r1?have=egg%2Cfeta");
  });
});
