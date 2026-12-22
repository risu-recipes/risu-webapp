import { describe, expect, it } from "vitest";
import { getIngredientImage, ingredientImageOf } from "./getIngredientImage";

const url = (name: string) => getIngredientImage(name);
const base = "https://www.themealdb.com/images/ingredients/";

describe("getIngredientImage", () => {
  it("lowercases and joins words with underscores", () => {
    expect(url("Olive Oil")).toBe(`${base}olive_oil-small.png`);
  });

  it("collapses runs of whitespace into one underscore", () => {
    expect(url("Olive   \t Oil")).toBe(`${base}olive_oil-small.png`);
  });

  it("strips diacritics instead of dropping letters", () => {
    expect(url("Jalapeño")).toBe(`${base}jalapeno-small.png`);
    expect(url("Crème fraîche")).toBe(`${base}creme_fraiche-small.png`);
  });

  it("keeps hyphens, as the file names do", () => {
    expect(url("Self-raising Flour")).toBe(`${base}self-raising_flour-small.png`);
  });

  it("ignores spaces around the name", () => {
    expect(url("  Olive Oil ")).toBe(`${base}olive_oil-small.png`);
  });

  it("removes other special characters", () => {
    expect(url("Salt & Pepper (fresh)")).toBe(`${base}salt__pepper_fresh-small.png`);
  });
});

describe("ingredientImageOf", () => {
  it("takes the linked food's picture, else the ingredient's name", () => {
    expect(ingredientImageOf("Rote Zwiebeln", { image: "Red Onions" })).toBe(`${base}red_onions-small.png`);
    expect(ingredientImageOf("Gochujang", { image: null })).toBe(`${base}gochujang-small.png`);
    expect(ingredientImageOf("Gochujang", undefined)).toBe(`${base}gochujang-small.png`);
  });
});
