import { labelIconIds } from "@risu/shared/visuals";
import { Flag } from "lucide-react";
import { describe, expect, it } from "vitest";
import { labelIconOptions, labelVisual } from "./labelVisual";

describe("labelVisual", () => {
  it("draws every icon id the API accepts", () => {
    for (const id of labelIconIds) {
      expect(labelVisual(id).icon).toBeTruthy();
    }
    expect(new Set(labelIconIds.map(labelVisual)).size).toBe(labelIconIds.length);
  });

  it("falls back to a flag for an unknown id", () => {
    expect(labelVisual("nope").icon).toBe(Flag);
  });
});

describe("labelIconOptions", () => {
  it("offers every icon id with a name", () => {
    const options = labelIconOptions();
    expect(options.map((option) => option.id)).toEqual([...labelIconIds]);
    expect(options.every((option) => option.label && !option.label.startsWith("labels:"))).toBe(true);
  });
});
