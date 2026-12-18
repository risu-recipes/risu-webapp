import type { Category } from "@risu/shared/category";
import { readFileSync } from "node:fs";
import { categoryIconIds } from "@risu/shared/visuals";
import { CookingPot, Croissant, Fish } from "lucide-react";
import { describe, expect, it } from "vitest";
import { makeCategory } from "../../test/recipeFixtures";
import {
  CATEGORY_ICON_KEYS,
  CATEGORY_ICONS,
  CATEGORY_TINT_KEYS,
  CATEGORY_TINTS,
  categoryVisualOf,
  getCategoryVisual,
  tintFromColor,
} from "./categoryVisual";

describe("category icons and tints", () => {
  it("offer every icon id of the API and 18 tints", () => {
    expect(CATEGORY_ICON_KEYS).toEqual([...categoryIconIds]);
    expect(CATEGORY_ICON_KEYS.every((key) => CATEGORY_ICONS[key].label)).toBe(true);
    expect(CATEGORY_TINT_KEYS).toHaveLength(18);
  });
});

describe("getCategoryVisual", () => {
  const cat = (patch: Partial<Category> = {}) => makeCategory({ id: "c", ...patch });

  it("falls back to a pot without tint when there are no categories", () => {
    expect(getCategoryVisual()).toEqual({ icon: CookingPot });
    expect(getCategoryVisual([])).toEqual({ icon: CookingPot });
  });

  it("uses the icon and tint of the first category", () => {
    const visual = getCategoryVisual([cat({ icon: "fish", tint: "snack" }), cat({ icon: "pastry", tint: "work" })]);
    expect(visual).toEqual({ icon: Fish, tint: "snack" });
  });

  it("leaves the tint out for a category without one", () => {
    expect(getCategoryVisual([cat({ icon: "pastry", tint: null })])).toEqual({ icon: Croissant });
  });

  it("falls back to the pot for an icon the app has no drawing for yet", () => {
    expect(getCategoryVisual([cat({ icon: "mystery" as Category["icon"], tint: "work" })])).toEqual({ icon: CookingPot, tint: "work" });
  });
});

describe("tints", () => {
  it("match the --tint-* colours in global.css", () => {
    const css = readFileSync("src/styles/global.css", "utf8");
    for (const key of CATEGORY_TINT_KEYS) {
      expect(css).toContain(`--tint-${key}: ${CATEGORY_TINTS[key].color};`);
    }
  });

  it("finds a tint by its hex colour, in any case", () => {
    expect(tintFromColor("#D0684A")).toBe("dinner");
    expect(tintFromColor("#000000")).toBeUndefined();
  });
});

describe("categoryVisualOf", () => {
  it("looks up the icon and leaves a missing tint out", () => {
    expect(categoryVisualOf({ icon: "fish", tint: "snack" })).toEqual({ icon: Fish, tint: "snack" });
    expect(categoryVisualOf({ icon: "fish", tint: null })).toEqual({ icon: Fish });
  });
});
