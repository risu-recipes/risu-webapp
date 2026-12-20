import { describe, expect, it } from "vitest";
import { tintChipProps } from "./tintChip";

describe("tintChipProps", () => {
  it("carries the tint and the ink that reads on it", () => {
    expect(tintChipProps("sky")).toEqual({ "className": "tint-chip", "data-tint": "sky", "data-ink": expect.stringMatching(/^(light|dark)$/) });
  });

  it("falls back to the neutral grey without a tint", () => {
    expect(tintChipProps(null)["data-tint"]).toBe("neutral");
    expect(tintChipProps(undefined)["data-tint"]).toBe("neutral");
  });
});
