import { describe, expect, it } from "vitest";
import { makeCollection } from "@/test/collectionFixtures";
import { makeOverview } from "@/test/recipeFixtures";
import { draftOf, patchOf } from "./collectionDraft";

const [a, b, c, d] = ["a", "b", "c", "d"].map((id) => makeOverview({ id }));
const saved = makeCollection({ name: "Dinners", description: "Fast", recipes: [a!, b!, c!], unavailableRecipeIds: ["gone"] });
const draft = draftOf(saved);

describe("patchOf", () => {
  it("is empty without a change, also with only spaces around the name", () => {
    expect(patchOf(saved, draft)).toEqual({});
    expect(patchOf(saved, { ...draft, name: " Dinners " })).toEqual({});
  });

  it("holds only the details that changed", () => {
    expect(patchOf(saved, { ...draft, name: "Weeknights " })).toEqual({ name: "Weeknights" });
    expect(patchOf(saved, { ...draft, description: "", visibility: "public" })).toEqual({ description: "", visibility: "public" });
  });

  it("names what was taken out and added at the end, without an order", () => {
    expect(patchOf(saved, { ...draft, recipes: [a!, c!] })).toEqual({ recipes: { remove: ["b"] } });
    expect(patchOf(saved, { ...draft, unavailableRecipeIds: [] })).toEqual({ recipes: { remove: ["gone"] } });
    // Also with an entry that cannot be opened, whose place is not known here
    expect(patchOf(saved, { ...draft, recipes: [a!, b!, c!, d!] })).toEqual({ recipes: { add: ["d"] } });
  });

  it("sends the order when a recipe moved", () => {
    expect(patchOf(saved, { ...draft, recipes: [c!, a!, b!] })).toEqual({ recipes: { order: ["c", "a", "b"] } });
    expect(patchOf(saved, { ...draft, recipes: [d!, a!, b!] })).toEqual({ recipes: { add: ["d"], remove: ["c"], order: ["d", "a", "b"] } });
  });

  it("sends nothing for a recipe taken out and added again in its place", () => {
    expect(patchOf(saved, { ...draft, recipes: [a!, b!].concat(c!) })).toEqual({});
  });
});
