import { describe, expect, it } from "vitest";
import { allToggled, areAllSelected, toggled } from "./selectedIds";

describe("selected ids", () => {
  it("puts an id in and takes it out again", () => {
    expect([...toggled(new Set(["a"]), "b")]).toEqual(["a", "b"]);
    expect([...toggled(new Set(["a", "b"]), "a")]).toEqual(["b"]);
  });

  it("adds everything shown to what the filter hides, and then selects none at all", () => {
    const all = allToggled(new Set(["hidden", "a"]), ["a", "b"]);
    expect([...all]).toEqual(["hidden", "a", "b"]);
    expect(areAllSelected(all, ["a", "b"])).toBe(true);
    expect(allToggled(all, ["a", "b"]).size).toBe(0);
  });

  it("does not call an empty list all selected", () => {
    expect(areAllSelected(new Set(["a"]), [])).toBe(false);
  });
});
