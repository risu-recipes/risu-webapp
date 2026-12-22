import { describe, expect, it } from "vitest";
import { moveAt, moveId, moveIdTo, moveTo, removeAt, replaceAt, updateAt } from "./listOps";

describe("replaceAt", () => {
  it("replaces one item without mutating the list", () => {
    const list = ["a", "b", "c"];
    expect(replaceAt(list, 1, "x")).toEqual(["a", "x", "c"]);
    expect(list).toEqual(["a", "b", "c"]);
  });
});

describe("updateAt", () => {
  it("changes one item from its current value without mutating the list", () => {
    const list = [1, 2, 3];
    expect(updateAt(list, 1, (n) => n * 10)).toEqual([1, 20, 3]);
    expect(list).toEqual([1, 2, 3]);
  });

  it("returns the same list for an index out of range", () => {
    const list = [1, 2];
    expect(updateAt(list, 2, (n) => n + 1)).toBe(list);
    expect(updateAt(list, -1, (n) => n + 1)).toBe(list);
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

describe("moveTo", () => {
  const list = ["a", "b", "c", "d"];

  it("moves an item forward and back, shifting the ones between", () => {
    expect(moveTo(list, 0, 2)).toEqual(["b", "c", "a", "d"]);
    expect(moveTo(list, 3, 1)).toEqual(["a", "d", "b", "c"]);
    expect(list).toEqual(["a", "b", "c", "d"]);
  });

  it("returns the list for the same index or an index out of range", () => {
    expect(moveTo(list, 1, 1)).toBe(list);
    expect(moveTo(list, -1, 1)).toBe(list);
    expect(moveTo(list, 1, 4)).toBe(list);
  });
});

describe("moveIdTo", () => {
  const ids = ["a", "b", "c"];

  it("moves the id to the index", () => {
    expect(moveIdTo(ids, "a", 2)).toEqual(["b", "c", "a"]);
  });

  it("leaves the ids alone for an unknown id", () => {
    expect(moveIdTo(ids, "x", 1)).toBe(ids);
  });
});
