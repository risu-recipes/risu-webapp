import { describe, expect, it } from "vitest";
import { inOrder, moveId } from "./labelOrder";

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

describe("inOrder", () => {
  it("sorts the items by the ids and keeps unknown ones at the end", () => {
    const items = [{ id: "a" }, { id: "new" }, { id: "b" }];
    expect(inOrder(items, ["b", "a"]).map((item) => item.id)).toEqual(["b", "a", "new"]);
  });
});
