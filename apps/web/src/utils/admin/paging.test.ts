import { describe, expect, it } from "vitest";
import { pageCount } from "./paging";

describe("pageCount", () => {
  it("rounds up", () => {
    expect(pageCount(26, 25)).toBe(2);
    expect(pageCount(25, 25)).toBe(1);
  });

  it("has one page when empty", () => {
    expect(pageCount(0, 25)).toBe(1);
  });
});
