import { describe, expect, it } from "vitest";
import { appendNew } from "./appendNew";

describe("appendNew", () => {
  it("adds the next page after the current one", () => {
    expect(appendNew([{ id: "a" }], [{ id: "b" }, { id: "c" }])).toEqual([{ id: "a" }, { id: "b" }, { id: "c" }]);
  });

  it("skips items that are already shown", () => {
    expect(appendNew([{ id: "a" }, { id: "b" }], [{ id: "b" }, { id: "c" }])).toEqual([{ id: "a" }, { id: "b" }, { id: "c" }]);
  });
});
