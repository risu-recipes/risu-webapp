import { describe, expect, it } from "vitest";
import { formatCategoryHint } from "./categoryHint";

describe("formatCategoryHint", () => {
  it("shows the recipe count", () => {
    expect(formatCategoryHint(0)).toBe("0 recipes");
    expect(formatCategoryHint(1)).toBe("1 recipe");
    expect(formatCategoryHint(12)).toBe("12 recipes");
  });
});
