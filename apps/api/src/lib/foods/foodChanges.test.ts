import { describe, expect, it } from "bun:test";
import { refreshDelay } from "./foodChanges";

describe("when recipes are matched again after food changes", () => {
  const timing = { quietMs: 5000, maxWaitMs: 60_000 };

  it("waits for a quiet moment after each change", () => {
    expect(refreshDelay(0, 0, timing)).toBe(5000);
    expect(refreshDelay(0, 20_000, timing)).toBe(5000);
  });

  it("waits no longer than the longest wait after the first change of a burst", () => {
    expect(refreshDelay(0, 57_000, timing)).toBe(3000);
    expect(refreshDelay(0, 61_000, timing)).toBe(0);
  });
});
