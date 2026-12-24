import { describe, expect, it } from "vitest";
import { foldText, textSearch } from "./text";

describe("foldText", () => {
  it.each([
    ["Crème Brûlée", "creme brulee"],
    ["JALAPEÑO", "jalapeno"],
    ["Fuß", "fuss"],
    ["Küchen", "küchen"],
    // The umlaut as two characters, as macOS writes file names
    ["Ku\u0308chen", "küchen"],
  ])("writes %s as %s", (text, folded) => {
    expect(foldText(text)).toBe(folded);
  });
});

describe("textSearch", () => {
  it("finds a text whatever its case and accents, in any of the given ones", () => {
    const matches = textSearch("creme");
    expect(matches("Crème brûlée")).toBe(true);
    expect(matches("Pudding", "With CREME on top")).toBe(true);
    expect(matches("Pudding", "")).toBe(false);
  });

  it("ignores the space a phone keyboard adds", () => {
    expect(textSearch(" soup ")("Tomato soup")).toBe(true);
    expect(textSearch("tomato soup")("Tomato soup")).toBe(true);
  });

  it("tells umlauts from their letters, as they make another word", () => {
    expect(textSearch("kuchen")("Küchenkräuter")).toBe(false);
    expect(textSearch("KÜCHEN")("Küchenkräuter")).toBe(true);
  });

  it("finds everything while nothing is typed", () => {
    expect(textSearch("  ")("Soup")).toBe(true);
    expect(textSearch("")()).toBe(true);
  });
});
