import { describe, expect, it } from "vitest";
import { makeOverview } from "../../../test/recipeFixtures";
import { recipesToPick } from "./recipesToPick";

const recipe = (id: string, title: string, description = "") => makeOverview({ id, title, description });
const library = [recipe("a", "Miso ramen"), recipe("b", "Greek salad", "With miso dressing"), recipe("c", "Pancakes")];
const many = Array.from({ length: 12 }, (_, index) => recipe(`m${index}`, `Recipe ${index}`));
const ids = (...args: Parameters<typeof recipesToPick>) => recipesToPick(...args).map(({ id }) => id);

describe("the recipes to pick from", () => {
  it("are the library, after picked ones from outside it", () => {
    expect(ids(library, { seen: [], first: [] }, "")).toEqual(["a", "b", "c"]);
    expect(ids(library, { seen: [recipe("x", "Theirs"), library[1]], first: ["x", "b"] }, "")).toEqual(["x", "a", "b", "c"]);
  });

  it("start with what was picked on arrival when some of it would be out of sight, and stay as they are otherwise", () => {
    expect(ids(many, { seen: [], first: ["m8", "m1"] }, "")).toEqual(many.map(({ id }) => id));
    expect(ids(many, { seen: [], first: ["m10", "m1"] }, "").slice(0, 4)).toEqual(["m1", "m10", "m0", "m2"]);
    // Someone else's first, and the ninth of the library is out of sight then
    expect(ids(many, { seen: [recipe("x", "Theirs")], first: ["x", "m8"] }, "").slice(0, 3)).toEqual(["x", "m8", "m0"]);
  });

  it("are searched by title and description", () => {
    expect(ids(library, { seen: [recipe("x", "Theirs")], first: [] }, " MISO ")).toEqual(["a", "b"]);
  });
});
