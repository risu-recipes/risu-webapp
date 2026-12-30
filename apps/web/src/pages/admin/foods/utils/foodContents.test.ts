import { describe, expect, it } from "vitest";
import { shownContents } from "./foodContents";

describe("shownContents", () => {
  it("takes the food's own contents first, also when it has none of them", () => {
    expect(shownContents({ own: [], builtIn: ["milk"], parent: ["egg"] })).toEqual({ contents: [], isInherited: false });
  });

  it("falls back to the built-in ones, then to the parent's", () => {
    expect(shownContents({ own: null, builtIn: ["milk"], parent: ["egg"] })).toEqual({ contents: ["milk"], isInherited: false });
    expect(shownContents({ own: null, builtIn: null, parent: ["egg"] })).toEqual({ contents: ["egg"], isInherited: true });
  });

  it("is not checked when nothing says", () => {
    expect(shownContents({ own: null, builtIn: null, parent: null })).toEqual({ contents: null, isInherited: false });
  });
});
