import type { Label } from "@risu/shared/label";
import { describe, expect, it } from "vitest";
import { labelsOfRecipe } from "./recipeLabelList";

const label = (id: string, position: number): Label => ({ id, text: id, color: "mint", icon: "flag", position });

describe("labelsOfRecipe", () => {
  it("lists the recipe's labels in the admin's order and skips unknown ids", () => {
    const labels = [label("a", 0), label("b", 1), label("c", 2)];
    expect(labelsOfRecipe({ labelIds: ["c", "gone", "a"] }, labels).map((l) => l.id)).toEqual(["a", "c"]);
  });

  it("is empty for a recipe without labels", () => {
    expect(labelsOfRecipe({ labelIds: [] }, [label("a", 0)])).toEqual([]);
  });
});
