import { describe, expect, it } from "vitest";
import { formatBytes } from "./formatBytes";

describe("formatBytes", () => {
  it("picks the unit", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(999)).toBe("999 B");
    expect(formatBytes(340_000_000)).toBe("340 MB");
    expect(formatBytes(1_250_000_000)).toBe("1.3 GB");
  });
});
