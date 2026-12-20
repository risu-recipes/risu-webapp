import { describe, expect, it } from "vitest";
import { cssString, decidePrintLayout, mmToPx, paperForLocale, PRINT_WIDTH_MM, printHeightMm, printMakes, printPageHeightPx, printSourceText, runningHeadCss } from "./printLayout";

describe("decidePrintLayout", () => {
  it("uses the side column when the recipe fits on one page", () => {
    expect(decidePrintLayout(600, 900)).toBe("side");
    expect(decidePrintLayout(900, 900)).toBe("side");
  });

  it("stacks a recipe that is taller than a page", () => {
    expect(decidePrintLayout(901, 900)).toBe("stacked");
  });
});

describe("the printable area", () => {
  it("is the width of A4 and the height of the paper, minus the 15 mm margins", () => {
    expect(PRINT_WIDTH_MM).toBe(180);
    expect(printHeightMm("a4")).toBe(267);
    expect(printHeightMm("letter")).toBeCloseTo(249.4);
    expect(mmToPx(25.4)).toBe(96);
    expect(printPageHeightPx("a4")).toBeCloseTo(1009.1, 0);
    expect(printPageHeightPx("letter")).toBeCloseTo(942.6, 0);
  });
});

describe("paperForLocale", () => {
  it("uses Letter for the US, Canada, Mexico and the Philippines", () => {
    expect(paperForLocale("en-US")).toBe("letter");
    expect(paperForLocale("en")).toBe("letter");
    expect(paperForLocale("fr-CA")).toBe("letter");
    expect(paperForLocale("es-MX")).toBe("letter");
  });

  it("uses A4 everywhere else, and when the language is unknown", () => {
    expect(paperForLocale("de")).toBe("a4");
    expect(paperForLocale("de-DE")).toBe("a4");
    expect(paperForLocale("en-GB")).toBe("a4");
    expect(paperForLocale(undefined)).toBe("a4");
    expect(paperForLocale("not a locale")).toBe("a4");
  });
});

describe("printMakes", () => {
  it("shows the recipe's own amount without a hint", () => {
    expect(printMakes({ amount: 4, unit: "servings" }, 1)).toMatchObject({ text: "4", unit: "servings", scaledFrom: undefined });
  });

  it("says what it was scaled from", () => {
    expect(printMakes({ amount: 4, unit: "servings" }, 2)).toMatchObject({ text: "8", scaledFrom: "4" });
    expect(printMakes({ amount: 4, unit: "" }, 1.5)).toMatchObject({ text: "6", unit: "", scaledFrom: "4" });
  });

  it("has nothing for a recipe without servings, unless it is scaled by a factor", () => {
    expect(printMakes({ amount: 0, unit: "" }, 1)).toBeNull();
    expect(printMakes({ amount: 0, unit: "" }, 2)).toMatchObject({ text: "2", isFactor: true });
  });
});

describe("printSourceText", () => {
  it("joins the name and the link without protocol", () => {
    expect(printSourceText({ name: "Chef Fatty", url: "https://cheffatty.com/recipes/noodles/" })).toBe("Chef Fatty · cheffatty.com/recipes/noodles");
  });

  it("handles a source with only a name or only a link", () => {
    expect(printSourceText({ name: "Grandma", url: "" })).toBe("Grandma");
    expect(printSourceText({ name: "", url: "http://example.com/a" })).toBe("example.com/a");
  });
});

describe("the running head", () => {
  it("quotes the text safely for CSS content", () => {
    expect(cssString("Mom's \"best\" \\ cake\nsecond line")).toBe("\"Mom's \\\"best\\\" \\\\ cake second line\"");
  });

  it("shows on the stacked layout's later pages only", () => {
    const css = runningHeadCss("Lomo Saltado", "4 servings · 1 h 15");
    expect(css).toContain("@page stacked { @top-left { content: \"Lomo Saltado\"; }");
    expect(css).toContain("@top-right { content: \"4 servings · 1 h 15\"; }");
    expect(css).toContain("@page stacked:first { @top-left { content: none; }");
  });
});
