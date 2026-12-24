import { describe, expect, it } from "vitest";
import { offerOf } from "./offer";

const nothing = { matches: 0, closest: 0 };

describe("what the button leads to", () => {
  it("is the matches of the scope, then everyone's, then the closest recipes, then everyone's closest", () => {
    expect(offerOf({ matches: 7, closest: 0 })).toEqual({ kind: "showCount", count: 7 });
    expect(offerOf({ matches: 0, closest: 5 }, { matches: 4, closest: 0 })).toEqual({ kind: "showEveryone", count: 4, from: "everyone" });
    expect(offerOf({ matches: 0, closest: 5 }, { matches: 0, closest: 8 })).toEqual({ kind: "showClosest", count: 5 });
    expect(offerOf(nothing, { matches: 0, closest: 8 })).toEqual({ kind: "showClosest", count: 8, from: "everyone" });
  });

  it("is nothing when no recipe uses any of the foods", () => {
    expect(offerOf(nothing, nothing)).toBeNull();
    expect(offerOf(nothing)).toBeNull();
  });
});
