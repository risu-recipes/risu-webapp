import { describe, expect, it } from "vitest";
import { moveAt, moveId, removeAt, replaceAt } from "./listOps";

describe("replaceAt", () => {
  it("replaces one item without mutating the list", () => {
    const list = ["a", "b", "c"];
    expect(replaceAt(list, 1, "x")).toEqual(["a", "x", "c"]);
    expect(list).toEqual(["a", "b", "c"]);
  });
});

describe("removeAt", () => {
  it("removes one item without mutating the list", () => {
    const list = ["a", "b", "c"];
    expect(removeAt(list, 0)).toEqual(["b", "c"]);
    expect(list).toEqual(["a", "b", "c"]);
  });
});

describe("moveAt", () => {
  it("moves an item up and down", () => {
    expect(moveAt(["a", "b", "c"], 1, true)).toEqual(["b", "a", "c"]);
    expect(moveAt(["a", "b", "c"], 1, false)).toEqual(["a", "c", "b"]);
  });

  it("does not mutate the list", () => {
    const list = ["a", "b"];
    moveAt(list, 0, false);
    expect(list).toEqual(["a", "b"]);
  });

  it("leaves the list alone at the edges", () => {
    const list = ["a", "b"];
    expect(moveAt(list, 0, true)).toBe(list);
    expect(moveAt(list, 1, false)).toBe(list);
  });
});

describe("moveId", () => {
  const ids = ["a", "b", "c"];

  it("swaps with the neighbour", () => {
    expect(moveId(ids, "b", "up")).toEqual(["b", "a", "c"]);
    expect(moveId(ids, "b", "down")).toEqual(["a", "c", "b"]);
  });

  it("stays put at the ends and for unknown ids", () => {
    expect(moveId(ids, "a", "up")).toBe(ids);
    expect(moveId(ids, "c", "down")).toBe(ids);
    expect(moveId(ids, "x", "down")).toBe(ids);
  });
});
