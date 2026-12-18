import type { Label } from "@risu/shared/label";
import { describe, expect, it } from "vitest";
import { labelsOfRecipe } from "./recipeLabelList";

const label = (id: string, text = id): Label => ({ id, text, color: "mint", icon: "flag" });

describe("labelsOfRecipe", () => {
  it("lists the recipe's labels alphabetically and skips unknown ids", () => {
    const labels = [label("c", "To try"), label("b", "New"), label("a", "Needs work")];
    expect(labelsOfRecipe({ labelIds: ["c", "gone", "a"] }, labels, "en-GB").map((l) => l.text)).toEqual(["Needs work", "To try"]);
  });

  it("sorts umlauts with their letter in German", () => {
    const labels = [label("u", "Überarbeiten"), label("z", "Zum Ausprobieren"), label("n", "Neu")];
    expect(labelsOfRecipe({ labelIds: ["u", "z", "n"] }, labels, "de-DE").map((l) => l.text)).toEqual(["Neu", "Überarbeiten", "Zum Ausprobieren"]);
  });

  it("is empty for a recipe without labels", () => {
    expect(labelsOfRecipe({ labelIds: [] }, [label("a")])).toEqual([]);
  });
});
