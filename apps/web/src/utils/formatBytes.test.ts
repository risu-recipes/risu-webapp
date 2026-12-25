import { describe, expect, it } from "vitest";
import { formatBytes } from "./formatBytes";

describe("formatBytes", () => {
  it("picks the unit, and never breaks before it", () => {
    expect(formatBytes(0)).toBe("0\u00A0B");
    expect(formatBytes(999)).toBe("999\u00A0B");
    expect(formatBytes(340_000_000)).toBe("340\u00A0MB");
    expect(formatBytes(1_250_000_000)).toBe("1.3\u00A0GB");
  });
});
