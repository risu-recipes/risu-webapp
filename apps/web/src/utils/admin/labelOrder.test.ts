import { describe, expect, it } from "vitest";
import { moveId } from "./labelOrder";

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
